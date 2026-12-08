import { NextResponse } from 'next/server';
import twilio from 'twilio';

export async function GET(request: Request) {
  const accountSid = request.headers.get('x-twilio-sid');
  const authToken = request.headers.get('x-twilio-token');
  
  if (!accountSid || !authToken) return NextResponse.json({ error: 'Missing credentials' }, { status: 400 });
  
  const client = twilio(accountSid, authToken);
  
  try {
    const incomingNumbers = await client.incomingPhoneNumbers.list({ limit: 20 });
    const numbers = incomingNumbers.map(n => ({
      friendlyName: n.friendlyName,
      phoneNumber: n.phoneNumber,
      sid: n.sid,
      voiceApplicationSid: n.voiceApplicationSid,
      verified: false
    }));

    // Your own numbers (e.g. your mobile) verified in Twilio under "Verified Caller IDs".
    // These can be shown as your caller ID on outgoing calls (not for SMS or incoming calls).
    let verifiedNumbers: any[] = [];
    try {
      const outgoing = await client.outgoingCallerIds.list({ limit: 20 });
      verifiedNumbers = outgoing
        .filter(o => !numbers.some(n => n.phoneNumber === o.phoneNumber))
        .map(o => ({
          friendlyName: o.friendlyName,
          phoneNumber: o.phoneNumber,
          sid: o.sid,
          voiceApplicationSid: null,
          verified: true
        }));
    } catch (e) {
      console.error('Could not load verified caller IDs', e);
    }

    return NextResponse.json({ numbers: [...numbers, ...verifiedNumbers] });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
