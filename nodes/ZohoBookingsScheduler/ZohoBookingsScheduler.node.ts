import type { IExecuteFunctions, INodeExecutionData, INodeProperties, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { credentialName } from '../../credentials/ZohoBookingsSchedulerOAuth2Api.credentials';
import { requestFor, resultFrom } from './BookingsApi';

const field = (
  name: string,
  displayName: string,
  operations: string[],
  placeholder?: string,
  description?: string,
  required = true,
): INodeProperties => ({
  name, displayName, type: 'string', default: '', required,
  displayOptions: { show: { operation: operations } },
  placeholder, description,
});

const availabilityAndBooking = ['getAvailability', 'createAppointment'];

export class ZohoBookingsScheduler implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Zoho Bookings',
    name: 'zohoBookingsScheduler',
    icon: { light: 'file:zohoBookings.png', dark: 'file:zohoBookings.png' },
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: 'Browse Zoho Bookings workspaces and staff, check availability, and manage appointments',
    defaults: { name: 'Zoho Bookings' },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: credentialName, required: true }],
    usableAsTool: true,
    properties: [
      {
        displayName: 'Resource', name: 'resource', type: 'options', noDataExpression: true,
        options: [
          { name: 'Appointment', value: 'appointment' },
          { name: 'Workspace', value: 'workspace' },
        ],
        default: 'workspace',
      },
      {
        displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true,
        displayOptions: { show: { resource: ['workspace'] } },
        options: [
          { name: 'List', value: 'listWorkspaces', action: 'List workspaces' },
          { name: 'List Services', value: 'listServices', action: 'List workspace services' },
          { name: 'List Staff', value: 'listStaff', action: 'List workspace staff' },
        ],
        default: 'listWorkspaces',
      },
      {
        displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true,
        displayOptions: { show: { resource: ['appointment'] } },
        options: [
          { name: 'Cancel', value: 'cancelAppointment', action: 'Cancel an appointment' },
          { name: 'Create', value: 'createAppointment', action: 'Create an appointment' },
          { name: 'Get', value: 'getAppointment', action: 'Get an appointment' },
          { name: 'Get Availability', value: 'getAvailability', action: 'Get staff availability' },
          { name: 'List', value: 'listAppointments', action: 'List appointments' },
          { name: 'Mark Completed', value: 'markCompleted', action: 'Mark an appointment as completed' },
          { name: 'Mark No Show', value: 'markNoShow', action: 'Mark an appointment as no show' },
          { name: 'Reschedule', value: 'rescheduleAppointment', action: 'Reschedule an appointment' },
        ],
        default: 'getAvailability',
      },
      field('workspaceId', 'Workspace ID', ['listServices', 'listStaff']),
      field('serviceId', 'Service ID', availabilityAndBooking),
      field('serviceId', 'Service ID', ['listStaff'], undefined, 'Filter staff by service', false),
      field('staffId', 'Staff ID', availabilityAndBooking),
      field('bookingId', 'Booking ID', ['getAppointment', 'rescheduleAppointment', 'cancelAppointment', 'markCompleted', 'markNoShow'], '#AN-00014'),
      field('rescheduleTime', 'New Local Start Time', ['rescheduleAppointment'], '2027-01-15 14:30', 'Local wall time as YYYY-MM-DD HH:mm[:ss] in the booking time zone'),
      field('fromTime', 'From', ['listAppointments'], '2027-01-15 00:00', 'Local wall time as YYYY-MM-DD HH:mm[:ss]', false),
      field('toTime', 'To', ['listAppointments'], '2027-01-15 23:59:59', 'Local wall time as YYYY-MM-DD HH:mm[:ss]', false),
      field('page', 'Page', ['listAppointments'], '1', 'Page number returned by Zoho', false),
      field('date', 'Date', ['getAvailability'], '2027-01-15', 'Date in the Zoho Bookings calendar as YYYY-MM-DD'),
      field('startTime', 'Local Start Time', ['createAppointment'], '2027-01-15 14:30', 'Local wall time as YYYY-MM-DD HH:mm[:ss] in the supplied time zone'),
      field('timezone', 'Time Zone', ['createAppointment'], 'Asia/Manila', 'Time zone identifier for the local start time'),
      field('customerName', 'Customer Name', ['createAppointment']),
      field('customerEmail', 'Customer Email', ['createAppointment']),
      field('customerPhone', 'Customer Phone', ['createAppointment']),
      field('additionalFields', 'Additional Fields', ['createAppointment'], '{"Company":"Example"}', 'JSON object keyed by your Zoho custom field names', false),
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const output: INodeExecutionData[] = [];
    for (let index = 0; index < items.length; index++) {
      try {
        const credential = await this.getCredentials(credentialName, index);
        const read = (name: string) => this.getNodeParameter(name, index, '') as string;
        const operation = read('operation');
        const request = requestFor(String(credential.region), operation, read);
        const response = await this.helpers.httpRequestWithAuthentication.call(
          this, credentialName, request, { oauth2: { tokenType: 'bearer' } },
        ).catch((error: unknown) => {
          const failure = error as { statusCode?: unknown; response?: { status?: unknown } } | null;
          const status = failure?.statusCode ?? failure?.response?.status;
          const code = typeof status === 'number' && status >= 400 && status <= 599 ? ' (HTTP ' + status + ')' : '';
          throw new NodeOperationError(this.getNode(), 'Could not complete the Zoho Bookings request' + code + '. Check your connection and Zoho permissions.', { itemIndex: index });
        });
        output.push({ json: resultFrom(response), pairedItem: { item: index } });
      } catch (error) {
        const failure = error instanceof Error ? error : new Error('Zoho Bookings failed');
        if (!this.continueOnFail() && failure instanceof NodeOperationError) throw failure;
        if (!this.continueOnFail()) throw new NodeOperationError(this.getNode(), failure, { itemIndex: index });
        output.push({ json: { error: failure.message }, pairedItem: { item: index } });
      }
    }
    return [output];
  }
}
