import type { ICredentialType, INodeProperties } from 'n8n-workflow';

export const credentialName = 'zohoBookingsSchedulerOAuth2Api';

export const regions = {
  com: 'United States',
  eu: 'Europe',
  in: 'India',
  'com.au': 'Australia',
  'com.cn': 'China',
  jp: 'Japan',
  sa: 'Saudi Arabia',
  ca: 'Canada',
} as const;

export class ZohoBookingsSchedulerOAuth2Api implements ICredentialType {
  name = credentialName;

  displayName = 'Zoho Bookings OAuth2 API';

  documentationUrl = 'https://www.zoho.com/bookings/help/api/v1/oauthauthentication.html';

  icon = { light: 'file:../nodes/ZohoBookingsScheduler/zohoBookings.png', dark: 'file:../nodes/ZohoBookingsScheduler/zohoBookings.png' } as const;

  extends = ['oAuth2Api'];

  properties: INodeProperties[] = [
    {
      displayName: 'Data Center',
      name: 'region',
      type: 'options',
      options: Object.entries(regions).map(([value, name]) => ({ name, value }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      default: 'com',
    },
    { displayName: 'Grant Type', name: 'grantType', type: 'hidden', default: 'authorizationCode' },
    {
      displayName: 'Authorization URL',
      name: 'authUrl',
      type: 'hidden',
      default: '=https://accounts.{{$self.region === "ca" ? "zohocloud.ca" : "zoho." + $self.region}}/oauth/v2/auth',
    },
    {
      displayName: 'Access Token URL',
      name: 'accessTokenUrl',
      type: 'hidden',
      default: '=https://accounts.{{$self.region === "ca" ? "zohocloud.ca" : "zoho." + $self.region}}/oauth/v2/token',
    },
    { displayName: 'Scope', name: 'scope', type: 'hidden', default: 'zohobookings.data.CREATE' },
    { displayName: 'Auth URI Query Parameters', name: 'authQueryParameters', type: 'hidden', default: 'access_type=offline&prompt=consent' },
    { displayName: 'Authentication', name: 'authentication', type: 'hidden', default: 'body' },
  ];
}
