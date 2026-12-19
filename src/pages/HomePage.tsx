import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Handshake,
  Layers,
  Megaphone,
  Rocket,
  Sparkles,
  Users,
} from "lucide-react";
import { CloudUniverseExperience } from "../components/three/CloudUniverseExperience";
import { ErrorState, LoadingState, useSeoTitle } from "../components/common/StateViews";
import { useUniverse } from "../context/UniverseContext";

gsap.registerPlugin(ScrollTrigger);

export function HomePage() {
  useSeoTitle(
    "Home",
    "AWS Student Builder Group at Ramdeobaba University, Nagpur — interactive 3D cloud infrastructure hub, workshops, study jams, speakers, and collaboration."
  );

  const { data, loading, error, refreshUniverse } = useUniverse();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroStageRef = useRef<HTMLElement | null>(null);
  const [heroScroll, setHeroScroll] = useState(0);
  const [cinemaMode, setCinemaMode] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const el = heroStageRef.current;
      if (!el) return;
      const ratio = Math.max(0, Math.min(1, window.scrollY / Math.max(el.offsetHeight, 1)));
      setHeroScroll(ratio);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!data || !rootRef.current) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.from(".gsap-hero-stagger", {
        y: 28,
        opacity: 0,
        duration: 0.85,
        stagger: 0.11,
        ease: "power3.out",
      });

      gsap.utils.toArray<HTMLElement>(".gsap-reveal").forEach((el) => {
        gsap.from(el, {
          y: 34,
          opacity: 0,
          duration: 0.75,
          ease: "power2.out",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [data]);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <LoadingState label="Initializing 3D Cloud Data Center..." />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <ErrorState message={error} onRetry={refreshUniverse} />
      </div>
    );
  }

  if (!data) return null;

  const { homepage, events, announcements } = data;
  const upcomingEvents = events.filter((e) => e.status === "upcoming").slice(0, 3);
  const pinnedAnnouncements = announcements.filter((a) => a.pinned).slice(0, 2);

  return (
    <div ref={rootRef}>
      {/* Full-Viewport Interactive 3D Cloud Universe Stage */}
      <section
        ref={heroStageRef}
        className="relative flex min-h-[calc(100vh-74px)] items-end overflow-hidden border-b border-white/10"
      >
        {/* Full-Bleed 3D WebGL Canvas + HUD Controls + Node Telemetry */}
        <div className="absolute inset-0 z-0">
          <CloudUniverseExperience
            scrollProgress={heroScroll}
            interactiveOverlay
            cinemaMode={cinemaMode}
            onToggleCinemaMode={() => setCinemaMode((v) => !v)}
          />
        </div>

        {/* Bottom-Left Compact Glassmorphic Overlay (symmetrical with bottom-right telemetry card) */}
        {!cinemaMode && (
          <div className="pointer-events-none relative z-10 w-full px-4 pb-4 pt-16 sm:px-4">
            <div className="max-w-md rounded-2xl border border-white/15 bg-navy-950/75 p-5 text-center backdrop-blur-xl sm:p-6">
              <div className="gsap-hero-stagger inline-flex items-center justify-center gap-2 rounded-full border border-aws-blue/35 bg-aws-blue/10 px-3 py-1 font-mono text-[11px] text-aws-blue">
                <span className="h-2 w-2 animate-pulse rounded-full bg-aws-emerald" />
                {homepage.heroBadge}
              </div>

              <h1 className="gsap-hero-stagger mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
                <span className="bg-gradient-to-r from-aws-orange via-amber-300 to-aws-blue bg-clip-text text-transparent">
                  {homepage.universeTitle}
                </span>
              </h1>

              <p className="gsap-hero-stagger mt-2.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                {homepage.universeSubtitle}
              </p>

              <div className="gsap-hero-stagger pointer-events-auto mt-4 flex flex-wrap items-center justify-center gap-3">
                <Link to="/events" className="btn-aws-primary px-4 py-2 text-xs sm:text-sm">
                  Explore Cloud Events
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/collaborators" className="btn-aws-secondary px-4 py-2 text-xs sm:text-sm">
                  <Handshake className="h-4 w-4 text-aws-blue" />
                  Collaborate
                </Link>
              </div>

              <div className="gsap-hero-stagger mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3.5 sm:grid-cols-4">
                {homepage.stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/10 bg-navy-900/70 p-2 text-center"
                  >
                    <div className="font-display text-xs font-bold text-white sm:text-sm">
                      {stat.value}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Scroll Cue */}
        <a
          href="#mission-chapter"
          aria-label="Scroll to explore chapters"
          className="absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-navy-950/75 px-3.5 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-md transition hover:border-aws-orange hover:text-white lg:inline-flex"
        >
          Explore More
          <ChevronDown className="h-3.5 w-3.5 animate-bounce text-aws-orange" />
        </a>
      </section>

      {/* Chapter 2: Mission & Digital Islands */}
      <section
        id="mission-chapter"
        className="border-b border-white/10 bg-navy-900/55 py-16 backdrop-blur-md"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="gsap-reveal grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="font-mono text-xs font-semibold uppercase tracking-widest text-aws-orange">
                Ramdeobaba University • Nagpur
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                Where Campus Builders Architect the Future
              </h2>
              <p className="mt-3 text-slate-300">{homepage.missionHighlight}</p>
            </div>
            <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
              <Link to="/about" className="btn-aws-secondary">
                <Sparkles className="h-4 w-4 text-aws-orange" />
                Mission &amp; Vision
              </Link>
              <Link to="/team" className="btn-aws-secondary">
                <Users className="h-4 w-4 text-aws-purple" />
                Meet the Team
              </Link>
            </div>
          </div>

          <div className="gsap-reveal mt-10 grid gap-6 md:grid-cols-3">
            <div className="glass-card-hover p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-aws-orange/15 text-aws-orange">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">Digital Cloud Islands</h3>
              <p className="mt-2 text-sm text-slate-300">
                Hands-on exploration across Compute, Serverless, Generative AI, and Edge Delivery.
              </p>
            </div>

            <div className="glass-card-hover p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-aws-blue/15 text-aws-blue">
                <Rocket className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">Study Jams &amp; Demos</h3>
              <p className="mt-2 text-sm text-slate-300">
                Peer-led AWS certification cohorts, live lab walkthroughs, and campus demo days.
              </p>
            </div>

            <div className="glass-card-hover p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-aws-purple/15 text-aws-purple">
                <Handshake className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">Industry &amp; Mentors</h3>
              <p className="mt-2 text-sm text-slate-300">
                Connecting RBU student builders with speakers, cloud engineers, and partners.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Chapter 3: Featured Upcoming Events */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="gsap-reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-semibold uppercase tracking-widest text-aws-blue">
                Campus Schedule
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                Upcoming Cloud Events
              </h2>
            </div>
            <Link to="/events" className="font-display text-sm font-semibold text-aws-orange hover:underline">
              View All Events →
            </Link>
          </div>

          <div className="gsap-reveal mt-8 grid gap-6 md:grid-cols-3">
            {upcomingEvents.map((evt) => (
              <article key={evt.id} className="glass-card-hover flex flex-col overflow-hidden">
                <div className="h-40 w-full overflow-hidden bg-navy-850">
                  <img
                    src={evt.imageUrl || "/assets/placeholders/event-workshop.jpg"}
                    alt={evt.title}
                    className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-aws-orange/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-aws-orange">
                      {evt.category}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-400">
                      <Calendar className="h-3.5 w-3.5" />
                      {evt.date}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-white">{evt.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm text-slate-300">{evt.description}</p>
                  <div className="mt-auto pt-4">
                    <Link
                      to="/events"
                      className="text-sm font-semibold text-aws-blue hover:text-aws-orange"
                    >
                      Inspect Details →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Chapter 4: Pinned Announcements & Collaborator Callout */}
      <section className="border-t border-white/10 bg-navy-900/45 py-16 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="gsap-reveal grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
                  <Megaphone className="h-5 w-5 text-aws-orange" />
                  Pinned Announcements
                </h2>
                <Link to="/announcements" className="text-sm font-semibold text-aws-blue hover:underline">
                  All Updates →
                </Link>
              </div>
              <div className="mt-5 space-y-4">
                {pinnedAnnouncements.length > 0 ? (
                  pinnedAnnouncements.map((ann) => (
                    <div key={ann.id} className="glass-card border-aws-orange/30 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-aws-orange/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-aws-orange">
                          Pinned • {ann.category}
                        </span>
                        <span className="font-mono text-xs text-slate-400">{ann.date}</span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-white">{ann.title}</h3>
                      <p className="mt-1.5 text-sm text-slate-300">{ann.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="glass-card p-6 text-sm text-slate-400">
                    No pinned announcements right now. Check the Announcements page for all updates.
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="glass-card flex h-full flex-col justify-between border-aws-purple/30 bg-gradient-to-br from-navy-900/90 to-aws-purple/10 p-7">
                <div>
                  <span className="font-mono text-xs font-semibold uppercase tracking-widest text-aws-purple">
                    Partner Portal
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-bold text-white">
                    {homepage.featuredCalloutTitle}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {homepage.featuredCalloutBody}
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to="/collaborators" className="btn-aws-primary">
                    Partner &amp; Sponsor Inquiry
                  </Link>
                  <Link to="/contact" className="btn-aws-secondary">
                    Contact Team
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
