'use client';

import { useCallback, useEffect, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  AlertCircle,
  Code2,
  FlaskConical,
  Mail,
  RotateCcw,
  Server,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getApiV1BaseUrl } from '@/lib/api-url';
import {
  DEMO_MONITOR,
  demoAuthHeaders,
  simulateDemoRun,
  type DemoCheck,
  type DemoMeta,
  type DemoRunResult,
  type DemoState,
} from '@/lib/demo';
import { cn } from '@/lib/utils';

type Scene = 'idle' | 'broken' | 'recovered';

const steps = [
  {
    num: '01',
    title: 'Add the customer API',
    desc: 'URL, method, expected status, and a 30-second check interval.',
    icon: Server,
  },
  {
    num: '02',
    title: 'The worker probes it',
    desc: 'Every interval it issues a real HTTP request and stores the result.',
    icon: Activity,
  },
  {
    num: '03',
    title: 'It breaks → alert',
    desc: 'A non-2xx response opens an incident and sends the on-call email.',
    icon: BellRing,
  },
  {
    num: '04',
    title: 'It recovers → resolved',
    desc: 'The next healthy check closes the incident and sends recovery.',
    icon: CheckCircle2,
  },
];

const sceneStep: Record<Scene, number> = {
  idle: 1,
  broken: 2,
  recovered: 3,
};

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function DemoPage() {
  const [meta, setMeta] = useState<DemoMeta | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [scene, setScene] = useState<Scene>('idle');
  const [result, setResult] = useState<DemoRunResult | null>(null);
  const [history, setHistory] = useState<DemoCheck[]>([]);
  const [loading, setLoading] = useState<DemoState | 'email' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = useCallback(async (
    state: DemoState,
    opts: { silent?: boolean; sendEmail?: boolean } = {}
  ) => {
    setLoading(opts.sendEmail ? 'email' : state);
    setNotice(null);

    let payload: DemoRunResult;

    try {
      const response = await fetch(`${getApiV1BaseUrl()}/demo/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...demoAuthHeaders() },
        body: JSON.stringify({ state, sendEmail: Boolean(opts.sendEmail) }),
      });
      if (!response.ok) throw new Error(`Demo API returned ${response.status}`);
      payload = await response.json();
      setOnline(true);
    } catch {
      payload = simulateDemoRun(state);
      setOnline(false);
    }

    setHistory((previous) => [...previous, payload.check].slice(-12));

    if (!opts.silent) {
      setResult(payload);
      setScene(state === 'broken' ? 'broken' : 'recovered');
      if (opts.sendEmail) {
        if (payload.delivery.status === 'sent') {
          setNotice('A real alert email was handed to Resend.');
        } else if (payload.delivery.status === 'failed') {
          setNotice(payload.delivery.reason || 'Resend rejected the message.');
        } else {
          setNotice(payload.delivery.reason || 'Email delivery was skipped.');
        }
      }
    }

    setLoading(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch(`${getApiV1BaseUrl()}/demo/meta`, { headers: demoAuthHeaders() })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: DemoMeta | null) => {
        if (!cancelled && data) setMeta(data);
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const initial = params.get('scene');

    if (initial === 'broken') {
      void run('broken');
    } else if (initial === 'recovered') {
      void (async () => {
        await run('broken', { silent: true });
        await run('healthy');
      })();
    }

    if (params.get('focus') === 'email') {
      const timer = setTimeout(() => {
        document.getElementById('alert-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 900);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [run]);

  const isBroken = scene === 'broken';
  const isRecovered = scene === 'recovered';
  const currentStep = sceneStep[scene];
  const total = history.length;
  const up = history.filter((check) => check.status === 'up').length;
  const uptime = total > 0 ? (up / total) * 100 : 100;

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-primary/15 blur-[140px]" />

      <div className="relative mx-auto max-w-7xl px-6 pb-20 pt-16 sm:px-8 lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mx-auto max-w-3xl text-center"
        >
          <Badge variant="outline" className="gap-2 px-3 py-1 text-sm">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Live proving ground
          </Badge>
          <h1 className="mt-6 font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Watch a broken API <span className="text-gradient">trigger a real alert</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            This is the whole loop your developers get: add a customer API, let the
            worker check it, break it, see the exact email that lands in the on-call
            inbox, then watch it recover. No signup required.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              size="lg"
              variant="gradient"
              onClick={() => void run('broken')}
              disabled={loading !== null}
            >
              <Zap className="mr-2 h-4 w-4" />
              {loading === 'broken' ? 'Running check…' : 'Break the checkout'}
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => void run('healthy')}
              disabled={loading !== null}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              {loading === 'healthy' ? 'Running check…' : 'Recover the checkout'}
            </Button>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            The demo target really returns <span className="font-mono">503 PAYMENT_PROVIDER_UNAVAILABLE</span>{' '}
            when broken and <span className="font-mono">200</span> when healthy.
          </p>
        </motion.div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => {
            const active = index === currentStep;
            const done = index < currentStep;
            return (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.06 }}
                className={cn(
                  'rounded-2xl border p-5 transition-all duration-300',
                  active
                    ? 'border-primary/40 bg-primary/10 glow-soft'
                    : 'border-border/60 bg-card/60'
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-xl',
                      active || done
                        ? 'bg-gradient-brand text-white'
                        : 'bg-muted text-muted-foreground'
                    )}
                  >
                    <step.icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">{step.num}</span>
                </div>
                <h3 className="mt-4 font-display text-sm font-semibold">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.desc}</p>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="space-y-6">
            <div className="rounded-2xl border border-border/60 bg-card/70 p-6 backdrop-blur-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                    Monitored endpoint
                  </p>
                  <h2 className="mt-2 font-display text-xl font-semibold">{DEMO_MONITOR.name}</h2>
                  <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                    {DEMO_MONITOR.url}
                  </p>
                </div>
                <Badge
                  variant={isBroken ? 'error' : isRecovered ? 'success' : 'secondary'}
                  dot
                  className="shrink-0"
                >
                  {isBroken ? 'DOWN' : isRecovered ? 'UP' : 'READY'}
                </Badge>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Method" value={DEMO_MONITOR.method} mono />
                <Stat label="Interval" value={`${DEMO_MONITOR.interval}s`} mono />
                <Stat label="Uptime" value={`${uptime.toFixed(0)}%`} />
                <Stat
                  label="Response"
                  value={result ? `${result.check.responseTime}ms` : '—'}
                />
              </div>

              <div className="mt-6">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Recent checks</span>
                  <span>{total} recorded</span>
                </div>
                <div className="mt-3 flex h-20 items-end gap-1.5">
                  {history.length === 0 ? (
                    <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-border/60 text-xs text-muted-foreground">
                      Run a check to populate history
                    </div>
                  ) : (
                    history.map((check, index) => (
                      <div
                        key={`${check.checkedAt}-${index}`}
                        className={cn(
                          'flex-1 rounded-t-md transition-all duration-500',
                          check.status === 'up' ? 'bg-emerald-500/70' : 'bg-red-500/70'
                        )}
                        style={{ height: `${Math.max(18, Math.min(100, (check.responseTime / 400) * 100))}%` }}
                        title={`${check.statusCode} · ${check.responseTime}ms`}
                      />
                    ))
                  )}
                </div>
              </div>

              <div className="mt-6 space-y-2">
                {history.length === 0 ? (
                  <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                    The worker will probe <span className="font-mono">{DEMO_MONITOR.method} {DEMO_MONITOR.url}</span>{' '}
                    every {DEMO_MONITOR.interval} seconds once you start.
                  </p>
                ) : (
                  [...history].reverse().slice(0, 5).map((check, index) => (
                    <div
                      key={`${check.checkedAt}-row-${index}`}
                      className="flex items-center justify-between rounded-lg border border-border/40 bg-background/40 px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full',
                            check.status === 'up' ? 'bg-emerald-400' : 'bg-red-400'
                          )}
                        />
                        <span className="font-mono">{check.statusCode ?? 'ERR'}</span>
                        <span className="text-muted-foreground">{check.error || 'OK'}</span>
                      </span>
                      <span className="flex items-center gap-3 text-muted-foreground">
                        <span>{check.responseTime}ms</span>
                        <span className="font-mono">{formatTime(check.checkedAt)}</span>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card/60 p-6">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                <Terminal className="h-4 w-4 text-primary" />
                What the worker did
              </h3>
              <div className="mt-4 space-y-3 text-xs">
                <TraceRow
                  icon={Code2}
                  label="Probe"
                  value={`GET ${DEMO_MONITOR.url} · expected 2xx`}
                />
                <TraceRow
                  icon={Activity}
                  label="Result"
                  value={
                    result
                      ? `${result.check.statusCode ?? 'ERR'} in ${result.check.responseTime}ms — ${result.check.error || 'healthy'}`
                      : 'No probe yet'
                  }
                />
                <TraceRow
                  icon={BellRing}
                  label="Status change"
                  value={
                    result
                      ? result.check.status === 'down'
                        ? 'UP → DOWN · incident opened'
                        : 'DOWN → UP · incident resolved'
                      : 'Waiting for a status change'
                  }
                />
                <TraceRow
                  icon={Mail}
                  label="Email"
                  value={
                    result
                      ? `${result.email.subject}`
                      : 'Nothing sent yet'
                  }
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 bg-card/70 p-6 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                  On-call inbox
                </p>
                <h2 className="mt-2 font-display text-xl font-semibold">
                  {isBroken ? 'Incident opened' : isRecovered ? 'Incident resolved' : 'No incident yet'}
                </h2>
              </div>
              <Badge
                variant={isBroken ? 'error' : isRecovered ? 'success' : 'secondary'}
                dot
              >
                {isBroken ? 'ALERT' : isRecovered ? 'RESOLVED' : 'IDLE'}
              </Badge>
            </div>

            {!result ? (
              <div className="mt-6 flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-border/60 bg-background/30 p-8 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <BellRing className="h-6 w-6" />
                </span>
                <p className="mt-4 max-w-xs text-sm text-muted-foreground">
                  Break the checkout to see the request failure, the incident, and the
                  exact email the on-call developer receives.
                </p>
              </div>
            ) : (
              <div id="alert-preview" className="mt-6 space-y-4">
                <div
                  className={cn(
                    'rounded-xl border p-4',
                    isBroken
                      ? 'border-red-500/30 bg-red-500/10'
                      : 'border-emerald-500/30 bg-emerald-500/10'
                  )}
                >
                  <div className="flex items-center gap-2">
                    {isBroken ? (
                      <AlertCircle className="h-4 w-4 text-red-400" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    )}
                    <p className="text-sm font-medium">{result.incident.message}</p>
                  </div>
                  <p className="mt-1 pl-6 text-xs text-muted-foreground">
                    {isBroken
                      ? 'The worker saw a non-2xx response and opened an incident.'
                      : 'A healthy check closed the incident and queued the recovery email.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      result.delivery.status === 'sent'
                        ? 'success'
                        : result.delivery.status === 'failed'
                          ? 'error'
                          : 'warning'
                    }
                    dot
                  >
                    {result.delivery.status === 'sent'
                      ? `Sent${result.delivery.to ? ` to ${result.delivery.to}` : ''}`
                      : result.delivery.status === 'failed'
                        ? 'Delivery failed'
                        : 'Delivery skipped'}
                  </Badge>
                  {online === false && (
                    <Badge variant="outline">Offline preview</Badge>
                  )}
                  {meta?.emailConfigured && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void run(result.check.status === 'down' ? 'broken' : 'healthy', {
                          sendEmail: true,
                        })
                      }
                      disabled={loading !== null}
                    >
                      <Mail className="mr-1.5 h-3.5 w-3.5" />
                      {loading === 'email' ? 'Sending…' : 'Send this alert for real'}
                    </Button>
                  )}
                </div>

                {(result.delivery.reason || notice) && (
                  <p className="text-xs text-muted-foreground">
                    {notice || result.delivery.reason}
                  </p>
                )}

                <div className="overflow-hidden rounded-xl border border-border/60 bg-white">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Email preview
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {result.email.subject}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      From API Monitor SaaS ·{' '}
                      {meta?.recipientSource === 'account'
                        ? 'to your account inbox'
                        : 'to the configured demo inbox'}
                      {meta?.alertTo ? ` (${meta.alertTo})` : ''}
                    </p>
                  </div>
                  <iframe
                    title="Alert email preview"
                    srcDoc={result.email.html}
                    sandbox=""
                    className="h-[330px] w-full bg-white"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 rounded-2xl border border-border/60 bg-card/50 p-6 text-sm text-muted-foreground">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            How honest is this demo?
          </h3>
          <ul className="mt-3 space-y-2">
            <li>
              The <span className="font-mono text-foreground">{DEMO_MONITOR.url}</span> target is a
              real endpoint on this API. It really returns <span className="font-mono">503</span>{' '}
              with <span className="font-mono">PAYMENT_PROVIDER_UNAVAILABLE</span> when broken and{' '}
              <span className="font-mono">200</span> when healthy.
            </li>
            <li>
              The email is rendered from the same template the production worker sends, so what
              you see is what an on-call developer gets.
            </li>
            <li>
              Real delivery needs <span className="font-mono">RESEND_API_KEY</span> and{' '}
              <span className="font-mono">ALERT_FROM_EMAIL</span> on the API service. If you are
              signed in, the alert goes to your account email; otherwise it goes to the configured
              demo inbox. Sending to arbitrary addresses needs a verified domain in Resend.
            </li>
            <li>
              On Render&apos;s free tier the service can sleep and its history resets on restart.
              That is a hosting limitation, not a monitoring one.
            </li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild size="sm">
              <Link href="/signup">
                Start monitoring your APIs
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/live-demo">
                <FlaskConical className="mr-2 h-4 w-4" />
                Run it on your account
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/docs">Read the docs</Link>
            </Button>
          </div>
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

function TraceRow({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border/40 bg-background/40 px-3 py-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
      <div>
        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 break-all font-mono text-[11px] text-foreground">{value}</p>
      </div>
    </div>
  );
}
