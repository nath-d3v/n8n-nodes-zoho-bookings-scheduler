const assert = require('node:assert/strict');
const test = require('node:test');
const { requestFor, resultFrom } = require('../dist/nodes/ZohoBookingsScheduler/BookingsApi');
const { ZohoBookingsScheduler } = require('../dist/nodes/ZohoBookingsScheduler/ZohoBookingsScheduler.node');

const fields = (values) => (key) => values[key] ?? '';
const appointment = {
  serviceId: '100000000000000001',
  staffId: '100000000000000002',
  startTime: '2027-01-15 14:30',
  timezone: 'Asia/Manila',
  customerName: 'Sample Customer',
  customerEmail: 'sample@example.com',
  customerPhone: '+639000000000',
};

test('uses the credential region and preserves Zoho IDs as strings', () => {
  const request = requestFor('eu', 'listServices', fields({ workspaceId: appointment.serviceId }));
  assert.equal(request.url, 'https://www.zohoapis.eu/bookings/v1/json/services');
  assert.equal(request.qs.workspace_id, appointment.serviceId);
  assert.throws(() => requestFor('constructor', 'listServices', fields({})), /data center/);
});

test('formats an availability date without applying the machine time zone', () => {
  const request = requestFor('com', 'getAvailability', fields({ ...appointment, date: '2028-02-29' }));
  assert.equal(request.qs.selected_date, '29-Feb-2028');
  assert.throws(() => requestFor('com', 'getAvailability', fields({ ...appointment, date: '2027-02-29' })), /valid date/);
});

test('sends multipart appointment data with local time and JSON custom fields', () => {
  const request = requestFor('com', 'createAppointment', fields({ ...appointment, additionalFields: '{"Company":"Example"}' }));
  assert.equal(request.method, 'POST');
  assert.equal(request.headers['Content-Type'], 'multipart/form-data');
  assert.equal(request.body.from_time, '15-Jan-2027 14:30:00');
  assert.equal(request.body.timezone, 'Asia/Manila');
  assert.equal(JSON.parse(request.body.customer_details).phone_number, appointment.customerPhone);
  assert.deepEqual(JSON.parse(request.body.additional_fields), { Company: 'Example' });
  assert.throws(() => requestFor('com', 'createAppointment', fields({ ...appointment, additionalFields: '[]' })), /JSON object/);
  assert.throws(() => requestFor('com', 'createAppointment', fields({ ...appointment, startTime: '2027-01-15T14:30:00Z' })), /without an offset/);
});

test('keeps empty availability and rejects API error envelopes without exposing their details', () => {
  const data = { data: [], time_zone: 'Asia/Manila' };
  assert.deepEqual(resultFrom({ response: { status: 'success', returnvalue: data } }), data);
  assert.throws(
    () => resultFrom({ response: { status: 'failure', returnvalue: { code: '1001', message: appointment.customerEmail } } }),
    { message: 'Zoho Bookings rejected the request (code 1001)' },
  );
  assert.throws(() => resultFrom({}), /unexpected response/);
});

test('processes workflow items independently with authenticated requests and paired outputs', async () => {
  const values = [
    { operation: 'listServices', workspaceId: '100000000000000001' },
    { operation: 'listServices', workspaceId: '' },
    { operation: 'listServices', workspaceId: '100000000000000003' },
  ];
  const requests = [];
  const context = {
    getInputData: () => values.map((json) => ({ json })),
    getCredentials: async () => ({ region: 'eu' }),
    getNodeParameter: (key, index) => values[index][key] ?? '',
    continueOnFail: () => true,
    helpers: {
      async httpRequestWithAuthentication(credential, request, options) {
        assert.equal(this, context);
        assert.equal(credential, 'zohoBookingsSchedulerOAuth2Api');
        assert.equal(options.oauth2.tokenType, 'bearer');
        requests.push(request.qs.workspace_id);
        return { response: { status: 'success', returnvalue: { data: [] } } };
      },
    },
  };

  const [output] = await new ZohoBookingsScheduler().execute.call(context);
  assert.deepEqual(requests, [values[0].workspaceId, values[2].workspaceId]);
  assert.deepEqual(output.map(({ pairedItem }) => pairedItem.item), [0, 1, 2]);
  assert.deepEqual(output[0].json, { data: [] });
  assert.match(output[1].json.error, /workspaceId/);
});

test('maps all operations shown in the picker to distinct Zoho API actions', () => {
  const pickers = new ZohoBookingsScheduler().description.properties.filter(({ name }) => name === 'operation');
  const input = fields({ ...appointment, workspaceId: '10001', date: '2027-01-15', bookingId: '#AN-00014', rescheduleTime: '2027-01-16 11:00' });
  const actions = pickers.flatMap(({ options }) => options).map(({ value }) => {
    const { method, url, body } = requestFor('com', value, input);
    return [method, url.split('/').pop(), body?.action].filter(Boolean).join(' ');
  });
  assert.deepEqual(actions.sort(), [
    'GET availableslots', 'GET getappointment', 'GET services', 'GET staffs', 'GET workspaces',
    'POST appointment', 'POST fetchappointment', 'POST rescheduleappointment',
    'POST updateappointment cancel', 'POST updateappointment completed', 'POST updateappointment noshow',
  ]);
  assert.deepEqual(requestFor('com', 'getAppointment', input).qs, { booking_id: '#AN-00014' });
  assert.equal(requestFor('com', 'rescheduleAppointment', input).body.start_time, '16-Jan-2027 11:00:00');
  assert.equal(requestFor('com', 'listAppointments', input).body.page, '1');
});
