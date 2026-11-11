# Zoho Bookings for n8n

An independent n8n community node for browsing workspaces, services, and staff, checking availability, and managing standard staff appointments.

| Operation | Input | Output |
| --- | --- | --- |
| Workspace → List | None | Workspaces accessible to the credential |
| List Services | Workspace ID | Zoho's service collection for the workspace |
| List Staff | Workspace ID and optional service ID | Staff records |
| Get Availability | Service ID, staff ID, date | Open slots and the time zone returned by Zoho |
| Appointment → Create | Service ID, staff ID, local start time, time zone, and customer details | Zoho's appointment record, including the booking ID |
| Appointment → List | Optional local date range and page number | A page of appointments with Zoho's pagination metadata. Without a date range, Zoho returns the current day's appointments |
| Appointment → Get | Booking ID | Appointment details |
| Appointment → Reschedule | Booking ID and new local start time | Updated appointment |
| Appointment → Cancel / Mark Completed / Mark No Show | Booking ID | Appointment update returned by Zoho |

The node can also be connected as a tool to an n8n AI Agent. Configure the resource and operation for the intended tool, and use n8n's human review controls where your workflow needs approval for appointment changes.

## Run locally

Use Node.js 24 and npm. From this folder, run `npm ci`, then `npm run build`, `npm test`, and `npm run dev`. The n8n CLI starts a local n8n instance with the node loaded.

Register a server-based client in the Zoho API Console for your account's data center. Add the OAuth redirect URL shown by n8n to the authorized redirect URLs. In n8n, create a **Zoho Bookings OAuth2 API** credential, select the matching data center, enter the client ID and secret, and connect the account. Zoho uses the `zohobookings.data.CREATE` scope for both listing services and creating appointments.

## Try the example

Import `examples/check-availability.json`. Select your Zoho credential and replace the sample service ID, staff ID, and date before running it. Use **List Services** to discover the service IDs for a workspace. The example reads availability only.

For a booking workflow, use **Appointment → Create** after the customer confirms a slot. Use the time zone from the availability response when mapping a slot. The node accepts local date/time values such as `2027-01-15 14:30` and sends the required Zoho format. Supply any fields required by your service as a JSON object in **Additional Fields**. For retries after a failed creation request, reconcile whether Zoho created the appointment before submitting it again.

## Docker testing

Copy the package tarball into your container's `/home/node/.n8n/nodes` directory and run `npm install ./n8n-nodes-zoho-bookings-scheduler-0.2.1.tgz` from that directory. Restart n8n to load the node. Start with **Workspace → List**, then use the returned workspace ID to fetch services and staff.

## Compatibility

Developed using Node.js 24 and n8n-workflow 2.16.0. Initial user testing was on self-hosted n8n 2.23.4. Appointment pagination is explicit through the Page field and the `next_page_available` response flag. Resource and collective bookings require operations beyond this initial staff-appointment implementation.

## Release status

The node has no runtime dependencies beyond the n8n host. GitHub Actions validates the source and publishes tagged releases to npm with provenance. n8n Creator Portal verification is a separate review.

To publish, configure npm trusted publishing for repository `nath-d3v/n8n-nodes-zoho-bookings-scheduler` and workflow `publish.yml`, or add a package-scoped `NPM_TOKEN` Actions secret for the initial release. Push a version tag matching package.json, for example `v0.2.1`. The Publish workflow can also be dispatched manually.

[Zoho Bookings API](https://www.zoho.com/bookings/help/api/v1/oauthauthentication.html) · [n8n verification guidelines](https://docs.n8n.io/integrations/creating-nodes/build/reference/verification-guidelines/)
