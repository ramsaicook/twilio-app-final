"use client";

import { useEffect, useState } from "react";
import { Device, Call } from "@twilio/voice-sdk";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Phone, PhoneOff, Send, PhoneIncoming, LogOut, Play, Download } from "lucide-react";

export default function TwilioSoftphone() {
  const [device, setDevice] = useState<Device | null>(null);
  const [connection, setConnection] = useState<Call | null>(null);
  const [token, setToken] = useState<string>("");
  const [numbers, setNumbers] = useState<any[]>([]);
  const [selectedNumber, setSelectedNumber] = useState<string>("");
  const [authError, setAuthError] = useState<string>("");
  
  // Call State
  const [destNumber, setDestNumber] = useState("");
  const [callStatus, setCallStatus] = useState("Offline");
  
  // SMS State
  const [smsDest, setSmsDest] = useState("");
  const [smsMessage, setSmsMessage] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [smsLoading, setSmsLoading] = useState(false);

  // Recordings State
  const [recordings, setRecordings] = useState<any[]>([]);
  
  // Settings State
  const [hasCredentials, setHasCredentials] = useState(false);
  const [inputSid, setInputSid] = useState("");
  const [inputToken, setInputToken] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(false);

  // App Features State
  const [forwardingNumber, setForwardingNumber] = useState("");
  const [recordCalls, setRecordCalls] = useState(false);
  const [doNotDisturb, setDoNotDisturb] = useState(false);
  const [appSettingsLoading, setAppSettingsLoading] = useState(false);

  useEffect(() => {
    checkSettings();
  }, []);

  const checkSettings = async () => {
    const lsAccountSid = localStorage.getItem('twilioAccountSid');
    const lsAuthToken = localStorage.getItem('twilioAuthToken');
    const lsApiKey = localStorage.getItem('twilioApiKey');
    const lsApiSecret = localStorage.getItem('twilioApiSecret');
    const lsTwimlAppSid = localStorage.getItem('twilioTwimlAppSid');
    const lsFwd = localStorage.getItem('twilioFwd') || "";
    const lsRec = localStorage.getItem('twilioRec') === 'true';
    const lsDnd = localStorage.getItem('twilioDnd') === 'true';
    
    if (lsAccountSid && lsAuthToken) {
      setHasCredentials(true);
      setInputSid(lsAccountSid);
      setInputToken(lsAuthToken);
      setForwardingNumber(lsFwd);
      setRecordCalls(lsRec);
      setDoNotDisturb(lsDnd);
      
      try {
        const numRes = await fetch("/api/twilio/numbers", {
          headers: {
            'x-twilio-sid': lsAccountSid,
            'x-twilio-token': lsAuthToken
          }
        });
        const numData = await numRes.json();
        if (numData.error) {
           setHasCredentials(false);
           setAuthError("Auth failed: " + numData.error);
           return;
        }
        setNumbers(numData.numbers || []);
        if (numData.numbers?.length > 0) setSelectedNumber(numData.numbers[0].phoneNumber);
        
        if (lsApiKey && lsApiSecret && lsTwimlAppSid) {
           fetchToken(lsAccountSid, lsApiKey, lsApiSecret, lsTwimlAppSid);
        }
        fetchMessages(lsAccountSid, lsAuthToken);
        fetchRecordings(lsAccountSid, lsAuthToken);
      } catch (e) {
        console.error(e);
      }
    } else {
      setHasCredentials(false);
    }
  };

  const saveCredentials = async () => {
    if (!inputSid || !inputToken) return;
    setSettingsLoading(true);
    setAuthError("");
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          accountSid: inputSid, 
          authToken: inputToken,
          apiKey: localStorage.getItem('twilioApiKey') || undefined,
          apiSecret: localStorage.getItem('twilioApiSecret') || undefined,
          twimlAppSid: localStorage.getItem('twilioTwimlAppSid') || undefined,
          forwardingNumber: localStorage.getItem('twilioFwd') || "",
          recordCalls: localStorage.getItem('twilioRec') === 'true',
          doNotDisturb: localStorage.getItem('twilioDnd') === 'true'
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      localStorage.setItem('twilioAccountSid', inputSid);
      localStorage.setItem('twilioAuthToken', inputToken);
      if (data.apiKey) localStorage.setItem('twilioApiKey', data.apiKey);
      if (data.apiSecret) localStorage.setItem('twilioApiSecret', data.apiSecret);
      if (data.twimlAppSid) localStorage.setItem('twilioTwimlAppSid', data.twimlAppSid);
      
      await checkSettings();
    } catch (e: any) {
      setAuthError("Failed to save credentials: " + e.message);
    } finally {
      setSettingsLoading(false);
    }
  };

  const fetchToken = async (sid?: string, key?: string, sec?: string, appSid?: string) => {
    try {
      const res = await fetch("/api/twilio/token", {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountSid: sid || localStorage.getItem('twilioAccountSid'),
          apiKey: key || localStorage.getItem('twilioApiKey'),
          apiSecret: sec || localStorage.getItem('twilioApiSecret'),
          twimlAppSid: appSid || localStorage.getItem('twilioTwimlAppSid')
        })
      });
      const data = await res.json();
      if (data.token) {
        setToken(data.token);
        setupDevice(data.token);
      }
    } catch (e) {
      console.error(e);
      setCallStatus("Failed to get token");
    }
  };
  
  const setupDevice = (token: string) => {
    const newDevice = new Device(token, {
      codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU],
    });

    newDevice.on("ready", () => setCallStatus("Ready"));
    newDevice.on("error", (error: any) => {
      console.error("Device error:", error);
      setCallStatus("Error: " + error.message);
    });
    
    newDevice.on("incoming", (call: Call) => {
      setConnection(call);
      setCallStatus("Incoming Call...");
      
      call.on("accept", () => setCallStatus("In Call"));
      call.on("disconnect", () => {
        setConnection(null);
        setCallStatus("Ready");
      });
      call.on("cancel", () => {
        setConnection(null);
        setCallStatus("Ready");
      });
      call.on("reject", () => {
        setConnection(null);
        setCallStatus("Ready");
      });
    });

    newDevice.register();
    setDevice(newDevice);
  };

  const makeCall = async () => {
    if (!device || !destNumber || !selectedNumber) return;
    try {
      setCallStatus("Calling...");
      const params = {
        To: destNumber,
        CallerId: selectedNumber
      };
      
      const call = await device.connect({ params });
      setConnection(call);
      setCallStatus("In Call");
      
      call.on("disconnect", () => {
        setConnection(null);
        setCallStatus("Ready");
      });
    } catch (error) {
      console.error("Call error", error);
      setCallStatus("Call Failed");
    }
  };

  const acceptCall = () => {
    if (connection) {
      connection.accept();
    }
  };

  const rejectCall = () => {
    if (connection) {
      connection.reject();
    }
  };

  // Keypad: before a call it types the number; during a call it sends the tones
  // (e.g. "press 1 for sales") to the other side's automated menu.
  const [keypadDigits, setKeypadDigits] = useState("");
  const pressKey = (key: string) => {
    if (connection && callStatus !== "Ready" && callStatus !== "Incoming Call..." && !callStatus.includes("Error")) {
      connection.sendDigits(key);
      setKeypadDigits((prev) => prev + key);
    } else {
      setDestNumber((prev) => prev + key);
    }
  };
  useEffect(() => {
    if (!connection) setKeypadDigits("");
  }, [connection]);
  // During a call, the computer keyboard's number keys, * and # also send tones
  useEffect(() => {
    const inCall = connection && callStatus !== "Ready" && callStatus !== "Incoming Call..." && !callStatus.includes("Error");
    if (!inCall) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (/^[0-9*#]$/.test(e.key)) pressKey(e.key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  const KEYS = [["1","2","3"],["4","5","6"],["7","8","9"],["*","0","#"]];
  const Keypad = ({ onKey }: { onKey: (k: string) => void }) => (
    <div className="grid grid-cols-3 gap-3 w-full max-w-[15rem] mx-auto">
      {KEYS.flat().map((k) => (
        <Button key={k} type="button" variant="outline" onClick={() => onKey(k)} className="h-14 text-xl font-semibold rounded-full">
          {k}
        </Button>
      ))}
    </div>
  );

  const hangUp = () => {
    if (connection) {
      connection.disconnect();
    }
  };

  const fetchMessages = async (sid?: string, token?: string) => {
    try {
      const res = await fetch("/api/twilio/sms", {
        headers: {
          'x-twilio-sid': sid || localStorage.getItem('twilioAccountSid') || '',
          'x-twilio-token': token || localStorage.getItem('twilioAuthToken') || ''
        }
      });
      const data = await res.json();
      if (data.messages) setMessages(data.messages);
    } catch (e) {
      console.error(e);
    }
  };

  const sendSms = async () => {
    if (!smsDest || !smsMessage || !selectedNumber) return;
    setSmsLoading(true);
    try {
      await fetch("/api/twilio/sms", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          'x-twilio-sid': localStorage.getItem('twilioAccountSid') || '',
          'x-twilio-token': localStorage.getItem('twilioAuthToken') || ''
        },
        body: JSON.stringify({ to: smsDest, from: selectedNumber, body: smsMessage }),
      });
      setSmsMessage("");
      fetchMessages();
    } catch (e) {
      console.error(e);
    } finally {
      setSmsLoading(false);
    }
  };

  const fetchRecordings = async (sid?: string, token?: string) => {
    try {
      const res = await fetch("/api/twilio/recordings", {
        headers: {
          'x-twilio-sid': sid || localStorage.getItem('twilioAccountSid') || '',
          'x-twilio-token': token || localStorage.getItem('twilioAuthToken') || ''
        }
      });
      const data = await res.json();
      if (data.recordings) setRecordings(data.recordings);
    } catch (e) {
      console.error(e);
    }
  };

  const configureNumber = async (sid: string) => {
    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          accountSid: localStorage.getItem('twilioAccountSid'),
          authToken: localStorage.getItem('twilioAuthToken'),
          apiKey: localStorage.getItem('twilioApiKey'),
          apiSecret: localStorage.getItem('twilioApiSecret'),
          twimlAppSid: localStorage.getItem('twilioTwimlAppSid'),
          forwardingNumber,
          doNotDisturb,
          recordCalls
        })
      });
      alert("Webhook successfully configured for this number!");
    } catch (e) {
      console.error(e);
      alert("Failed to configure webhook");
    }
  };

  const saveAppSettings = async () => {
    setAppSettingsLoading(true);
    try {
      localStorage.setItem('twilioFwd', forwardingNumber);
      localStorage.setItem('twilioRec', recordCalls ? 'true' : 'false');
      localStorage.setItem('twilioDnd', doNotDisturb ? 'true' : 'false');
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          accountSid: localStorage.getItem('twilioAccountSid'),
          authToken: localStorage.getItem('twilioAuthToken'),
          apiKey: localStorage.getItem('twilioApiKey'),
          apiSecret: localStorage.getItem('twilioApiSecret'),
          twimlAppSid: localStorage.getItem('twilioTwimlAppSid'),
          forwardingNumber, 
          recordCalls, 
          doNotDisturb 
        }),
      });
    } catch (e) {
      console.error(e);
    } finally {
      setAppSettingsLoading(false);
    }
  };

  const logout = () => {
    localStorage.clear();
    setHasCredentials(false);
    setInputSid("");
    setInputToken("");
    setForwardingNumber("");
    setRecordCalls(false);
    setDoNotDisturb(false);
  };

  if (!hasCredentials) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Twilio Setup</CardTitle>
            <CardDescription>Enter your Twilio Account SID and Auth Token to get started.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {authError && (
              <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm">
                {authError}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1 block">Account SID</label>
              <Input 
                placeholder="AC..." 
                value={inputSid} 
                onChange={(e) => setInputSid(e.target.value)} 
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Auth Token</label>
              <Input 
                type="password"
                placeholder="Your Auth Token" 
                value={inputToken} 
                onChange={(e) => setInputToken(e.target.value)} 
              />
            </div>
            <Button onClick={saveCredentials} disabled={settingsLoading} className="w-full">
              {settingsLoading ? "Saving..." : "Save Credentials"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-4xl shadow-sm">
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-2xl">Twilio Web Phone</CardTitle>
              <CardDescription>Make and receive calls & SMS from your browser.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={logout} title="Log Out" className="text-slate-500 hover:text-slate-800">
              <LogOut className="h-4 w-4 mr-2" />
              Disconnect
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-6 flex gap-4 items-end">
            <div className="flex-1">
              <label className="text-sm font-medium mb-1 block">Call / text from this number</label>
              <Select value={selectedNumber} onValueChange={setSelectedNumber}>
                <SelectTrigger className="w-full max-w-sm">
                  <SelectValue placeholder="Select a number" />
                </SelectTrigger>
                <SelectContent>
                  {numbers.length === 0 && <SelectItem value="none" disabled>No numbers found</SelectItem>}
                  {numbers.map((n) => (
                    <SelectItem key={n.sid} value={n.phoneNumber}>
                      {n.friendlyName} ({n.phoneNumber}){n.verified ? " – my own number, calls only" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {numbers.find(n => n.phoneNumber === selectedNumber && !n.verified) && (
              <Button variant="outline" onClick={() => configureNumber(numbers.find(n => n.phoneNumber === selectedNumber)!.sid)}>
                Sync Number Webhook
              </Button>
            )}
          </div>

          <Tabs defaultValue="phone">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="phone">Phone</TabsTrigger>
              <TabsTrigger value="sms">SMS</TabsTrigger>
              <TabsTrigger value="voicemail">Recordings</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>
            
            <TabsContent value="phone" className="p-4 border rounded-md mt-4 flex flex-col items-center bg-white">
              <div className="text-sm font-semibold mb-4 text-slate-500">
                Status: {doNotDisturb ? <span className="text-amber-600">Do Not Disturb (Voicemail Only)</span> : callStatus}
              </div>
              
              {!connection || callStatus === "Ready" || callStatus.includes("Error") ? (
                <div className="flex flex-col gap-4 w-full max-w-sm">
                  <Input 
                    type="tel" 
                    placeholder="Enter number (e.g. +1234567890)" 
                    value={destNumber} 
                    onChange={(e) => setDestNumber(e.target.value)}
                    className="text-center text-lg h-12"
                  />
                  <Keypad onKey={pressKey} />
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" className="flex-1" onClick={() => setDestNumber((p) => p.slice(0, -1))}>⌫ Delete</Button>
                    <Button type="button" variant="ghost" className="flex-1" onClick={() => setDestNumber((p) => p ? p : "+")}>+ (international)</Button>
                  </div>
                  <Button onClick={makeCall} size="lg" className="w-full bg-green-600 hover:bg-green-700" disabled={!device || !selectedNumber || selectedNumber === 'none'}>
                    <Phone className="mr-2 h-5 w-5" /> Call
                  </Button>
                </div>
              ) : callStatus === "Incoming Call..." ? (
                <div className="flex gap-4">
                  <Button onClick={acceptCall} size="lg" className="bg-green-600 hover:bg-green-700">
                    <PhoneIncoming className="mr-2 h-5 w-5" /> Accept
                  </Button>
                  <Button onClick={rejectCall} size="lg" variant="destructive">
                    <PhoneOff className="mr-2 h-5 w-5" /> Reject
                  </Button>
                </div>
              ) : (
                <div className="flex gap-4 flex-col items-center">
                  <div className="text-2xl font-mono mb-4 text-green-600 animate-pulse">In Call...</div>
                  {recordCalls && <div className="text-xs font-semibold text-red-500 mb-2 flex items-center"><span className="w-2 h-2 rounded-full bg-red-500 mr-2 animate-pulse"></span>Recording Active</div>}
                  <div className="text-lg font-mono h-7 tracking-widest text-slate-600">{keypadDigits}</div>
                  <Keypad onKey={pressKey} />
                  <Button onClick={hangUp} size="lg" variant="destructive" className="rounded-full w-20 h-20 shadow-lg">
                    <PhoneOff className="h-8 w-8" />
                  </Button>
                </div>
              )}
            </TabsContent>
            
            <TabsContent value="sms" className="p-4 border rounded-md mt-4 bg-white">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-medium mb-4">Send Message</h3>
                  <div className="space-y-4">
                    <Input 
                      placeholder="To Number (e.g. +1234567890)" 
                      value={smsDest} 
                      onChange={(e) => setSmsDest(e.target.value)}
                    />
                    <Input 
                      placeholder="Message content..." 
                      value={smsMessage} 
                      onChange={(e) => setSmsMessage(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && sendSms()}
                    />
                    <Button onClick={sendSms} disabled={smsLoading || !selectedNumber || selectedNumber === 'none' || !!numbers.find(n => n.phoneNumber === selectedNumber)?.verified} className="w-full">
                      {smsLoading ? "Sending..." : <><Send className="mr-2 h-4 w-4" /> Send</>}
                    </Button>
                  </div>
                </div>
                
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-medium">Recent Messages</h3>
                    <Button variant="outline" size="sm" onClick={() => fetchMessages()}>Refresh</Button>
                  </div>
                  <ScrollArea className="h-[300px] border rounded-md p-4 bg-slate-50">
                    {messages.length === 0 && <p className="text-muted-foreground text-sm text-center mt-10">No messages found.</p>}
                    <div className="space-y-4">
                      {messages.map((msg, i) => {
                        const isOutgoing = msg.direction === 'outbound-api' || msg.direction === 'outbound-reply';
                        return (
                          <div key={msg.sid || i} className={`flex flex-col ${isOutgoing ? 'items-end' : 'items-start'}`}>
                            <div className={`px-3 py-2 rounded-lg max-w-[85%] ${isOutgoing ? 'bg-blue-600 text-white' : 'bg-white border text-slate-800'}`}>
                              <p className="text-sm">{msg.body}</p>
                            </div>
                            <span className="text-[10px] text-slate-400 mt-1">
                              {isOutgoing ? `To: ${msg.to}` : `From: ${msg.from}`} • {new Date(msg.dateSent).toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="voicemail" className="p-4 border rounded-md mt-4 bg-white">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium">Recordings & Voicemails</h3>
                <Button variant="outline" size="sm" onClick={() => fetchRecordings()}>Refresh</Button>
              </div>
              <ScrollArea className="h-[300px] border rounded-md p-4 bg-slate-50">
                {recordings.length === 0 && <p className="text-muted-foreground text-sm text-center mt-10">No recordings found.</p>}
                <div className="space-y-3">
                  {recordings.map((rec, i) => (
                    <div key={rec.sid || i} className="flex justify-between items-center p-3 bg-white border rounded-md">
                      <div>
                        <p className="font-medium text-sm">Duration: {rec.duration} seconds</p>
                        <p className="text-xs text-slate-500">{new Date(rec.dateCreated).toLocaleString()}</p>
                      </div>
                      <div className="flex gap-2">
                        {rec.url && <audio controls src={rec.url} className="h-8 w-48" />}
                        {rec.url && <Button variant="ghost" size="icon" asChild>
                          <a href={rec.url} target="_blank" rel="noreferrer" download><Download className="h-4 w-4" /></a>
                        </Button>}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="settings" className="p-6 border rounded-md mt-4 bg-white">
              <h3 className="text-xl font-semibold mb-6">Application Settings</h3>
              
              <div className="space-y-8 max-w-lg">
                <div className="space-y-3">
                  <h4 className="text-base font-medium">Do Not Disturb (Voicemail Only)</h4>
                  <div className="flex items-center gap-2 p-4 border rounded-md bg-amber-50 border-amber-200">
                    <input 
                      type="checkbox" 
                      id="doNotDisturb" 
                      checked={doNotDisturb}
                      onChange={(e) => setDoNotDisturb(e.target.checked)}
                      className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                    />
                    <label htmlFor="doNotDisturb" className="text-sm font-medium cursor-pointer text-amber-900">
                      Send all inbound calls directly to Voicemail
                    </label>
                  </div>
                  <p className="text-sm text-slate-500">
                    When enabled, your phone will not ring. Callers will immediately hear a greeting and be asked to leave a message. Note: even if this is disabled, missed calls (after 20 seconds of ringing) will still fallback to voicemail automatically!
                  </p>
                </div>

                <div className="space-y-3">
                  <h4 className="text-base font-medium">Call Forwarding</h4>
                  <p className="text-sm text-slate-500">
                    If set, incoming calls will ring your browser AND this physical mobile number simultaneously. The first one to answer connects the call.
                  </p>
                  <div>
                    <Input 
                      placeholder="e.g. +1234567890" 
                      value={forwardingNumber}
                      onChange={(e) => setForwardingNumber(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-base font-medium">Call Recording</h4>
                  <div className="flex items-center gap-2 p-4 border rounded-md bg-slate-50">
                    <input 
                      type="checkbox" 
                      id="recordCalls" 
                      checked={recordCalls}
                      onChange={(e) => setRecordCalls(e.target.checked)}
                      className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <label htmlFor="recordCalls" className="text-sm font-medium cursor-pointer">
                      Automatically record all answered calls
                    </label>
                  </div>
                </div>

                <Button onClick={saveAppSettings} disabled={appSettingsLoading} size="lg" className="w-full">
                  {appSettingsLoading ? "Saving..." : "Save Preferences"}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}