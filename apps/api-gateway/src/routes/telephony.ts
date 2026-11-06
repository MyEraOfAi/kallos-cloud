import { Router, Request, Response } from 'express';

export const telephonyRouter: Router = Router();

// POST /api/v1/telephony/inbound - Carrier Inbound Call Handler (Exotel / Twilio / Plivo)
telephonyRouter.post('/inbound', (req: Request, res: Response) => {
  const from = req.body.From || req.body.CallFrom || req.body.from || '+919876543210';
  const to = req.body.To || req.body.CallTo || req.body.to || '+918045678901';
  const callSid = req.body.CallSid || req.body.CallSid || `CALL_${Date.now()}`;

  console.log(`[Telephony Inbound] Incoming call from ${from} to virtual line ${to} (SID: ${callSid})`);

  // Return carrier voice instruction to stream media to KallOS Voice Engine WebSocket
  const wsStreamUrl = `wss://${req.headers.host || 'localhost:8000'}/ws/call/priya`;

  // Twilio / Exotel compatible media streaming XML response
  res.type('text/xml');
  return res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Connect>
        <Stream url="${wsStreamUrl}">
            <Parameter name="customerPhone" value="${from}" />
            <Parameter name="callerId" value="${to}" />
        </Stream>
    </Connect>
</Response>`);
});

// POST /api/v1/telephony/status - Carrier Call Status Callback (ringing, in-progress, completed, busy, no-answer)
telephonyRouter.post('/status', (req: Request, res: Response) => {
  const { CallSid, CallStatus, CallDuration, AnsweredBy } = req.body;
  console.log(`[Telephony Status] Call ${CallSid}: Status = ${CallStatus}, Duration = ${CallDuration}s, AnsweredBy = ${AnsweredBy || 'human'}`);

  return res.json({
    status: 'recorded',
    callSid: CallSid,
    callStatus: CallStatus,
    duration: CallDuration
  });
});
