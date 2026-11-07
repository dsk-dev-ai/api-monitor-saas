'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  Mail,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';

import { api } from '@/lib/api-client';
import { cn, formatDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch, SwitchThumb } from '@/components/ui/switch';
import { StatusBadge } from '@/components/monitors/status-badge';

type LabState = 'healthy' | 'broken';

interface LabCheck {
  id: string;
  status: 'up' | 'down' | 'degraded';
  statusCode: number | null;
  responseTime: number;
  error: string | null;
  checkedAt: string;
}

interface LabAlert {
  id: string;
  status: string;
  message: string;
  sentAt: string;
}

interface LabPayload {
  monitor: {
    id: string;
    name: string;
    url: string;
    method: string;
    interval: number;
    timeout: number;
    isActive: boolean;
    isPaused: boolean;
  } | null;
  state: LabState;
  latestCheck: LabCheck | null;
  checks: LabCheck[];
  alerts: LabAlert[];
  recipient: string;
  alertFrom: string | null;
  emailConfigured: boolean;
}

export default function LiveDemoPage() {
  const [data, setData] = useState<LabPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [waitingFor, setWaitingFor] = useState<LabState | null>(null);
  const [calling, setCalling] = useState(false);
  const [apiResult, setApiResult] = useState<{ status: number; body: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { data: payload } = await api.get('/demo/lab');
      setData(payload);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Could not load the live demo.');
    } finally {
      setLoading(false);
    }
  }, []);

  const setup = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: payload } = await api.post('/demo/lab/setup');
      setData(payload);
    } catch (err: any) {
      setError(err?.message || 'Could not prepare the live demo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void setup();
  }, [setup]);

  useEffect(() => {
    const timer = setInterval(() => {
      void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!waitingFor || !data?.latestCheck) return;
    const expected = waitingFor === 'healthy' ? 'up' : 'down';
    if (data.latestCheck.status === expected) {
      setWaitingFor(null);
      setNotice(
        waitingFor === 'broken'
          ? 'The worker saw the outage. The alert is in your Alerts tab and the alert email was handed to Resend.'
          : 'The worker saw the recovery. The incident was resolved and the recovery email was handed to Resend.'
      );
    }
  }, [waitingFor, data]);

  const toggle = async (healthy: boolean) => {
    if (!data?.monitor || toggling) return;
    const next: LabState = healthy ? 'healthy' : 'broken';
    setToggling(true);
    setNotice(null);
    setWaitingFor(next);
    try {
      const { data: payload } = await api.post('/demo/lab/toggle', { state: next });
      setData(payload);
    } catch (err: any) {
      setWaitingFor(null);
      setNotice(err?.message || 'Could not change the demo API state.');
    } finally {
      setToggling(false);
    }
  };

  const callApi = async () => {
    if (!data?.monitor) return;
    setCalling(true);
    setApiResult(null);
    try {
      const response = await fetch(data.monitor.url, { cache: 'no-store' });
      const text = await response.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Not JSON; show the raw body.
      }
      setApiResult({ status: response.status, body: formatted.slice(0, 700) });
    } catch (err: any) {
      setApiResult({ status: 0, body: err?.message || 'Request failed' });
    } finally {
      setCalling(false);
    }
  };

  const desiredUp = data?.state === 'healthy';
  const latest = data?.latestCheck;
  const isUp = latest?.status === 'up';
  const statusLabel = !latest
    ? 'WAITING'
    : latest.status === 'up'
      ? 'UP'
      : latest.status === 'degraded'
        ? 'DEGRADED'
        : 'DOWN';
  const statusVariant = !latest ? 'secondary' : isUp ? 'success' : latest.status === 'degraded' ? 'warning' : 'error';
  const history = data ? [...data.checks].reverse() : [];
  const ready = Boolean(data?.monitor && latest);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-56 rounded-lg" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-[420px] rounded-2xl" />
          <Skeleton className="h-[420px] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex h-[400px] items-center justify-center">
        <div className="text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-destructive" />
          <p className="text-destructive">{error}</p>
          <Button className="mt-4" onClick={() => void setup()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <FlaskConical className="h-4 w-4 text-primary" />
            Live proving ground
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">
            Live demo
          </h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">
            This provisions a real monitor on your account, pointed at a customer API you
            control. Turn the API off and the worker will detect the outage, open an alert,
            and email you. Turn it back on to watch it recover.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw className={cn('mr-2 h-4 w-4', loading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2">
                    <Server className="h-5 w-5 text-primary" />
                    <span className="truncate">
                      {data?.monitor?.name ?? 'Preparing your monitor…'}
                    </span>
                  </CardTitle>
                  <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
                    {data?.monitor?.url ?? '—'}
                  </p>
                </div>
                <Badge variant={statusVariant} dot className="shrink-0">
                  {statusLabel}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-background/40 p-4">
                <div>
                  <p className="text-sm font-medium">Customer API</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {desiredUp
                      ? 'Checkout is healthy and returns 200.'
                      : 'Checkout returns 503 PAYMENT_PROVIDER_UNAVAILABLE.'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      desiredUp ? 'text-emerald-400' : 'text-red-400'
                    )}
                  >
                    {desiredUp ? 'ON' : 'OFF'}
                  </span>
                  <Switch
                    checked={desiredUp}
                    disabled={!ready || toggling}
                    onCheckedChange={(checked) => void toggle(checked)}
                    className="data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-red-500/60"
                    aria-label="Toggle the customer API"
                  >
                    <SwitchThumb />
                  </Switch>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Method" value={data?.monitor?.method ?? 'GET'} mono />
                <Stat label="Interval" value={`${data?.monitor?.interval ?? 30}s`} mono />
                <Stat
                  label="Last status"
                  value={latest ? String(latest.statusCode ?? 'ERR') : '—'}
                  mono
                />
                <Stat
                  label="Response"
                  value={latest ? `${latest.responseTime}ms` : '—'}
                />
              </div>

              <div className="rounded-xl border border-border/40 bg-background/40 p-4">
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>Latest worker check</span>
                  <span>
                    {latest ? formatDate(latest.checkedAt) : 'waiting for the first check'}
                  </span>
                </div>
                {latest ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge status={latest.status} />
                    <span className="font-mono text-xs">{latest.statusCode ?? 'ERR'}</span>
                    <span className="text-xs text-muted-foreground">
                      {latest.error || 'OK'}
                    </span>
                  </div>
                ) : (
                  <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    The worker runs every ~30 seconds. The toggle unlocks after the first check.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Recent checks</span>
                  <span>{history.length} recorded</span>
                </div>
                <div className="mt-3 flex h-20 items-end gap-1.5">
                  {history.length === 0 ? (
                    <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-border/60 text-xs text-muted-foreground">
                      Waiting for the worker
                    </div>
                  ) : (
                    history.map((check) => (
                      <div
                        key={check.id}
                        className={cn(
                          'flex-1 rounded-t-md transition-all duration-500',
                          check.status === 'up'
                            ? 'bg-emerald-500/70'
                            : check.status === 'degraded'
                              ? 'bg-amber-500/70'
                              : 'bg-red-500/70'
                        )}
                        style={{
                          height: `${Math.max(18, Math.min(100, (check.responseTime / 400) * 100))}%`,
                        }}
                        title={`${check.statusCode ?? 'ERR'} · ${check.responseTime}ms`}
                      />
                    ))
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => void callApi()} disabled={!data?.monitor || calling}>
                  {calling ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="mr-2 h-4 w-4" />
                  )}
                  Call the API myself
                </Button>
                {data?.monitor && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/monitors/${data.monitor.id}`}>
                      Open monitor
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                )}
              </div>

              {apiResult && (
                <div className="rounded-xl border border-border/60 bg-background/40 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Direct response</span>
                    <Badge variant={apiResult.status >= 200 && apiResult.status < 300 ? 'success' : 'error'}>
                      {apiResult.status === 0 ? 'ERROR' : `HTTP ${apiResult.status}`}
                    </Badge>
                  </div>
                  <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted/40 p-3 font-mono text-[11px] text-foreground">
                    {apiResult.body}
                  </pre>
                </div>
              )}

              {waitingFor && (
                <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/10 p-4 text-sm">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-medium">Waiting for the worker&apos;s next check…</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      The worker polls every ~{data?.monitor?.interval ?? 30} seconds. The
                      status above updates on its own.
                    </p>
                  </div>
                </div>
              )}

              {notice && (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <p>{notice}</p>
                </div>
              )}

              {error && (
                <p className="flex items-center gap-2 text-xs text-destructive">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {error}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" />
                What is real here
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <Step
                num="01"
                icon={Server}
                title="A real monitor on your account"
                desc="It appears in Monitors and is checked by the same worker as every other monitor."
              />
              <Step
                num="02"
                icon={Activity}
                title="A real HTTP request"
                desc="The customer API really returns 200 when on and 503 PAYMENT_PROVIDER_UNAVAILABLE when off."
              />
              <Step
                num="03"
                icon={BellRing}
                title="A real status change"
                desc="When the worker sees the change, it writes an Alert row shown in your Alerts tab."
              />
              <Step
                num="04"
                icon={Mail}
                title="A real email to you"
                desc="The worker sends the same template through Resend to the address on your account."
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                    On-call inbox
                  </p>
                  <CardTitle className="mt-2 flex items-center gap-2 text-lg">
                    <Mail className="h-4 w-4 text-primary" />
                    {data?.recipient ?? 'Your account email'}
                  </CardTitle>
                </div>
                <Badge variant={data?.emailConfigured ? 'success' : 'warning'} dot>
                  {data?.emailConfigured ? 'Resend ready' : 'Not configured'}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                From {data?.alertFrom ?? 'the configured sender'} · the worker attempts to email
                this address automatically on every status change.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {!data?.emailConfigured && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <p className="text-xs text-muted-foreground">
                    This deployment has no Resend credentials, so the alert is still recorded
                    in the Alerts tab but no email is sent.
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-border/60 bg-background/40 p-4 text-xs text-muted-foreground">
                The shared <span className="font-mono">onboarding@resend.dev</span> sender only
                delivers to the Resend account owner. Any other address needs a verified domain
                in Resend; the alert is recorded either way.
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Recent alerts for this monitor</span>
                  <Button asChild size="sm" variant="ghost" className="h-7 px-2">
                    <Link href="/alerts">
                      All alerts
                      <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>

                <div className="mt-3 space-y-2">
                  {!data?.alerts.length ? (
                    <div className="rounded-xl border border-dashed border-border/60 p-5 text-center text-xs text-muted-foreground">
                      <Zap className="mx-auto mb-2 h-5 w-5 text-primary/70" />
                      No alerts yet. Turn the customer API off to create one.
                    </div>
                  ) : (
                    data.alerts.slice(0, 5).map((alert) => (
                      <div
                        key={alert.id}
                        className="rounded-xl border border-border/60 bg-accent/30 p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <StatusBadge status={alert.status} />
                          <span className="text-[11px] text-muted-foreground">
                            {formatDate(alert.sentAt)}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-foreground">{alert.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Zap className="h-4 w-4 text-primary" />
                The loop
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <LoopRow done={ready} label="Monitor provisioned for your account" />
              <LoopRow done={Boolean(latest)} label="Worker recorded a check" />
              <LoopRow
                done={data?.alerts.some((alert) => alert.message.includes('is DOWN')) ?? false}
                label="Outage opened an alert and attempted the email"
              />
              <LoopRow
                done={data?.alerts.some((alert) => alert.message.includes('is back UP')) ?? false}
                label="Recovery closed the incident"
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-border/40 bg-background/40 p-3">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className={cn('mt-1 text-sm font-semibold', mono && 'font-mono')}>{value}</p>
    </div>
  );
}

function Step({
  num,
  icon: Icon,
  title,
  desc,
}: {
  num: string;
  icon: typeof Server;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">
          <span className="mr-2 font-mono text-[10px] text-muted-foreground">{num}</span>
          {title}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

function LoopRow({ done, label }: { done: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      {done ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
      ) : (
        <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
      )}
      <span className={done ? 'text-foreground' : undefined}>{label}</span>
    </div>
  );
}
