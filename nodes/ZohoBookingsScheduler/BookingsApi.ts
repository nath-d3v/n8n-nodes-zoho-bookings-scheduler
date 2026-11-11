import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';
import { regions } from '../../credentials/ZohoBookingsSchedulerOAuth2Api.credentials';

export function requestFor(
  region: string,
  operation: string,
  read: (field: string) => string,
): IHttpRequestOptions {
  if (!Object.hasOwn(regions, region)) throw new Error('Select a supported Zoho data center');

  const url = 'https://www.zohoapis.' + region + '/bookings/v1/json/';
  const required = (field: string) => {
    const value = read(field).trim();
    if (!value) throw new Error(field + ' must not be empty');
    return value;
  };
  const get = (endpoint: string, qs: IDataObject = {}): IHttpRequestOptions =>
    ({ method: 'GET', url: url + endpoint, qs, json: true });
  const post = (endpoint: string, body: IDataObject): IHttpRequestOptions =>
    ({ method: 'POST', url: url + endpoint, headers: { 'Content-Type': 'multipart/form-data' }, body, json: true });

  if (operation === 'listWorkspaces') return get('workspaces');
  if (operation === 'listServices') {
    return get('services', { workspace_id: required('workspaceId') });
  }
  if (operation === 'listStaff') {
    const service = read('serviceId').trim();
    return get('staffs', { workspace_id: required('workspaceId'), ...(service && { service_id: service }) });
  }
  if (operation === 'getAppointment') {
    return get('getappointment', { booking_id: required('bookingId') });
  }
  if (operation === 'listAppointments') {
    const body: IDataObject = { page: '1' };
    const from = read('fromTime').trim();
    const to = read('toTime').trim();
    const page = read('page').trim();
    if (from) body.from_time = zohoDate(from, true);
    if (to) body.to_time = zohoDate(to, true);
    if (page) {
      if (!/^[1-9]\d*$/.test(page)) throw new Error('Page must be a positive integer');
      body.page = page;
    }
    return post('fetchappointment', body);
  }
  if (operation === 'rescheduleAppointment') {
    return post('rescheduleappointment', {
      booking_id: required('bookingId'),
      start_time: zohoDate(required('rescheduleTime'), true),
    });
  }
  const statusActions = { cancelAppointment: 'cancel', markCompleted: 'completed', markNoShow: 'noshow' } as const;
  if (Object.hasOwn(statusActions, operation)) {
    return post('updateappointment', {
      booking_id: required('bookingId'),
      action: statusActions[operation as keyof typeof statusActions],
    });
  }

  if (operation !== 'createAppointment' && operation !== 'getAvailability') {
    throw new Error('Unsupported Zoho Bookings operation');
  }
  const service_id = required('serviceId');
  const staff_id = required('staffId');

  if (operation === 'getAvailability') {
    return {
      method: 'GET',
      url: url + 'availableslots',
      qs: { service_id, staff_id, selected_date: zohoDate(required('date')) },
      json: true,
    };
  }

  const additionalFields = read('additionalFields').trim();
  const body: IDataObject = {
    service_id,
    staff_id,
    from_time: zohoDate(required('startTime'), true),
    timezone: required('timezone'),
    customer_details: JSON.stringify({ name: required('customerName'), email: required('customerEmail'), phone_number: required('customerPhone') }),
  };

  if (additionalFields) {
    let fields: unknown;
    try { fields = JSON.parse(additionalFields); }
    catch { fields = undefined; }
    if (!isObject(fields)) throw new Error('Additional Fields must be a JSON object');
    body.additional_fields = JSON.stringify(fields);
  }

  return post('appointment', body);
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function zohoDate(value: string, withTime = false): string {
  const match = (withTime
    ? /^(\d{4})-(\d{2})-(\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/
    : /^(\d{4})-(\d{2})-(\d{2})$/).exec(value);
  const message = withTime ? 'Enter a valid local start time as YYYY-MM-DD HH:mm[:ss], without an offset' : 'Enter a valid date as YYYY-MM-DD';
  if (!match) throw new Error(message);
  const [, year, month, day, hour, minute, second = '00'] = match;
  const parsed = new Date(year + '-' + month + '-' + day + 'T00:00:00Z');
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== year + '-' + month + '-' + day) {
    throw new Error(message);
  }
  const date = day + '-' + months[Number(month) - 1] + '-' + year;
  return withTime ? date + ' ' + hour + ':' + minute + ':' + second : date;
}

function isObject(value: unknown): value is IDataObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function resultFrom(response: unknown): IDataObject {
  const envelope = isObject(response) ? response.response : undefined;
  if (!isObject(envelope)) throw new Error('Zoho Bookings returned an unexpected response');
  const result = envelope.returnvalue;
  if (envelope.status !== 'success') {
    const code = isObject(result) ? result.code ?? result.error_code : undefined;
    const safeCode = typeof code === 'number' || (typeof code === 'string' && /^\d{1,12}$/.test(code));
    throw new Error('Zoho Bookings rejected the request' + (safeCode ? ' (code ' + String(code) + ')' : ''));
  }
  if (!isObject(result)) throw new Error('Zoho Bookings returned an unexpected result');
  return result;
}
