"use client";
/**
 * Security alerts for Jaguar's owner (/settings/owner-alerts): gets this
 * device's push address so the owner can paste it into Vercel as
 * SECURITY_ALERT_DEVICES. Then the server pushes to this device when someone
 * floods a route, probes the minute watcher, or pages block unexpected code
 * (security-alerts.ts).
 *
 * The address is shown only to whoever opens this page on their own device,
 * and it lets nobody read anything: alerts are encrypted for this device and
 * signed with Jaguar's private key, which never leaves the server.
 */
import { useState } from "react";
import { ownerAlertDevice } from "@/features/push/push-client";

export function OwnerAlerts() {
  const [value, setValue] = useState<string | null>(null);
  const [note, setNote] = useState("");

  async function connect() {
    setNote("");
    const device = await ownerAlertDevice().catch(() => null);
    if (device) setValue(device);
    else
      setNote(
        "This device can't get alerts: allow notifications for Jaguar, and check the VAPID keys are set in Vercel.",
      );
  }

  return (
    <div className="mx-auto max-w-xl space-y-3 py-6 text-[13px] leading-relaxed">
      <h1 className="text-foreground text-lg font-semibold">Security alerts</h1>
      <p className="text-muted">
        For Jaguar&apos;s owner. Connect this device and Jaguar&apos;s server will alert it when
        something looks like an attack. Every event is also in Vercel&apos;s logs (search
        &quot;[security]&quot;).
      </p>
      <ol className="text-muted list-decimal space-y-1 pl-5">
        <li>Press the button and allow notifications.</li>
        <li>Copy the text that appears.</li>
        <li>
          In Vercel: the project, Settings, Environment Variables. Add{" "}
          <code className="text-foreground">SECURITY_ALERT_DEVICES</code> with that text
          (Production), then redeploy.
        </li>
      </ol>
      <button
        type="button"
        onClick={connect}
        className="bg-brand rounded-lg px-3 py-1.5 font-semibold text-white"
      >
        Connect this device
      </button>
      {note && <p className="text-muted">{note}</p>}
      {value && (
        <textarea
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="border-border bg-background text-foreground h-32 w-full rounded-lg border p-2 font-mono text-[11px]"
        />
      )}
    </div>
  );
}
