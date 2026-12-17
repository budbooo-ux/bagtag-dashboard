// ── ADVICE ENGINE ─────────────────────────────────────────────────────────────
// Builds the Advice tab from the ad rows, using the same scoring rules as the
// Campaigns tab. Nothing here is hand-written per campaign: refresh the data
// and the advice follows.

export const RULES = {
  scale:    { ctr: 0.05,  cpc: 2 },  // CTR ≥ 5% and CPC < ฿2
  optimise: { ctr: 0.03,  cpc: 4 },  // CTR ≥ 3% and CPC < ฿4
  pause:    { ctr: 0.015, cpc: 6 },  // CTR < 1.5% or CPC > ฿6
};

// Same thresholds as the Campaigns tab status pill.
export function scoreTier({ ctr = 0, cpc = 999, spend = 0 }) {
  if (spend === 0) return "inactive";
  if (ctr >= RULES.scale.ctr && cpc < RULES.scale.cpc) return "scale";
  if (ctr >= RULES.optimise.ctr && cpc < RULES.optimise.cpc) return "optimise";
  if (ctr < RULES.pause.ctr || cpc > RULES.pause.cpc) return "pause";
  return "watch";
}

const RECENT_DAYS = 2;   // "recent" window: the last N dates in the data
const SPIKE_RATIO = 1.5; // recent CPC this many times the range CPC counts as a spike
const MIN_CLICKS  = 10;  // below this, flag the call as a small sample

const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
const metrics = rows => {
  const spend = sum(rows, "spend"), impressions = sum(rows, "impressions"), lc = sum(rows, "lc");
  return {
    spend, impressions, lc,
    ctr: impressions > 0 ? lc / impressions : 0,
    cpc: lc > 0 ? spend / lc : (spend > 0 ? Infinity : 0),
  };
};

const pct = n => `${(n * 100).toFixed(1)}%`;
const baht = n => (Number.isFinite(n) ? `฿${n.toFixed(2)}` : "no clicks");
const bahtR = n => `฿${Math.round(n).toLocaleString("en-US")}`;
const md = d => {
  const [, m, day] = d.split("-").map(Number);
  return `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m - 1]} ${day}`;
};

/** Per-campaign summary over the whole range plus the recent window. */
export function summariseCampaigns(rows) {
  const dates = [...new Set(rows.map(r => r.date))].sort();
  const recentDates = new Set(dates.slice(-RECENT_DAYS));
  const by = {};
  rows.forEach(r => (by[r.campaign] ??= []).push(r));

  return Object.entries(by).map(([campaign, rs]) => {
    const all = metrics(rs);
    const recentRows = rs.filter(r => recentDates.has(r.date));
    const days = [...new Set(rs.map(r => r.date))].sort();
    return {
      campaign, ...all,
      tier: scoreTier(all),
      days,
      dailySpend: all.spend / days.length,
      running: recentRows.length > 0,
      recent: recentRows.length ? metrics(recentRows) : null,
      recentFrom: [...recentDates].sort()[0],
    };
  });
}

/** The parts of the rule a campaign misses, in words. */
function gaps(c, bar) {
  const out = [];
  if (c.ctr < bar.ctr) out.push(`CTR ${pct(c.ctr)} is under ${pct(bar.ctr)}`);
  if (!(c.cpc < bar.cpc)) out.push(`CPC ${baht(c.cpc)} is not under ฿${bar.cpc}`);
  return out;
}

const whyLine = c => {
  const parts = [`CTR ${pct(c.ctr)} · CPC ${baht(c.cpc)} · ${bahtR(c.spend)} spent · ${c.lc} clicks`];
  parts.push(`${c.days.length} day${c.days.length > 1 ? "s" : ""} active (${md(c.days[0])}${c.days.length > 1 ? `–${md(c.days.at(-1))}` : ""})`);
  if (c.lc < MIN_CLICKS) parts.push(`small sample, only ${c.lc} clicks`);
  return parts.join(" · ");
};

/**
 * Build the advice cards.
 * @param {Array} adRows  RAW_ADS rows for one account
 * @param {Array} igRows  RAW_IG rows (optional)
 */
export function buildAdvice(adRows, igRows = []) {
  const camps = summariseCampaigns(adRows);
  const lastDate = [...new Set(adRows.map(r => r.date))].sort().at(-1);

  // Recent CPC spikes on campaigns that score well over the range.
  const spikes = camps.filter(c =>
    (c.tier === "scale" || c.tier === "optimise") && c.recent && c.recent.lc > 0 &&
    c.recent.cpc > RULES.optimise.cpc && c.recent.cpc > c.cpc * SPIKE_RATIO
  );
  const spikeSet = new Set(spikes.map(c => c.campaign));

  const scale    = camps.filter(c => c.tier === "scale" && !spikeSet.has(c.campaign)).sort((a, b) => b.lc - a.lc);
  const optimise = camps.filter(c => c.tier === "optimise" && !spikeSet.has(c.campaign)).sort((a, b) => b.lc - a.lc);
  const watch    = camps.filter(c => c.tier === "watch").sort((a, b) => b.spend - a.spend);
  const pause    = camps.filter(c => c.tier === "pause").sort((a, b) => b.spend - a.spend);

  // Where freed-up budget should go: the best running Scale campaign, else the best running Optimise one.
  const target = scale.find(c => c.running) || optimise.find(c => c.running) || null;

  const cards = [];

  scale.forEach(c => cards.push({
    tier: "scale", flag: "🔥", title: `Scale: ${c.campaign}`,
    why: whyLine(c),
    action: c.running
      ? `Meets the Scale rule (CTR ≥ ${pct(RULES.scale.ctr)}, CPC < ฿${RULES.scale.cpc}). Raise the daily budget about 30–50% from its ${bahtR(c.dailySpend)}/day average and watch CPC for 2 days.`
      : `Meets the Scale rule but has not spent since ${md(c.days.at(-1))}. Restart it at about ${bahtR(c.dailySpend)}/day.`,
  }));

  optimise.forEach(c => cards.push({
    tier: "optimise", flag: "✅", title: `Optimise: ${c.campaign}`,
    why: whyLine(c),
    action: `Keep it running. To reach Scale: ${gaps(c, RULES.scale).join(" and ")}. ` +
      (c.ctr < RULES.scale.ctr ? "Test new creative or hooks to lift CTR." : "Tighten the audience to bring CPC down.") +
      (c.running ? "" : ` Not spending since ${md(c.days.at(-1))}.`),
  }));

  spikes.forEach(c => cards.push({
    tier: "watch", flag: "⚠️", title: `Watch: ${c.campaign} (CPC spike)`,
    why: `${md(c.recentFrom)}–${md(lastDate)}: CPC ${baht(c.recent.cpc)} on ${c.recent.lc} clicks, against ${baht(c.cpc)} over the whole range (CTR ${pct(c.ctr)}).`,
    action: `Scores ${c.tier === "scale" ? "Scale" : "Optimise"} over the range, but recent CPC is over ฿${RULES.optimise.cpc}. If it stays there another day, cut the budget about 20%. Possible audience fatigue: refresh the creative.`,
  }));

  watch.forEach(c => cards.push({
    tier: "watch", flag: "⚠️", title: `Watch: ${c.campaign}`,
    why: whyLine(c),
    action: `Borderline: ${gaps(c, RULES.optimise).join(" and ")}. ` +
      (c.running ? "Hold the budget and recheck after the next refresh." : `Not spending since ${md(c.days.at(-1))}; only relaunch with a change.`),
  }));

  const pauseReason = c => [
    c.ctr < RULES.pause.ctr && `CTR under ${pct(RULES.pause.ctr)}`,
    c.cpc > RULES.pause.cpc && `CPC over ฿${RULES.pause.cpc}`,
  ].filter(Boolean).join(" and ");

  pause.filter(c => c.running).forEach(c => {
    const move = target && target.campaign !== c.campaign ? ` Move its ~${bahtR(c.dailySpend)}/day to ${target.campaign}.` : "";
    cards.push({
      tier: "pause", flag: "🛑", title: `Pause: ${c.campaign}`,
      why: whyLine(c),
      action: `Hits the Pause rule (${pauseReason(c)}). Pause it now.${move}`,
    });
  });

  // Campaigns that hit the Pause rule but have already stopped spending: one card, not one each.
  const stopped = pause.filter(c => !c.running);
  if (stopped.length) cards.push({
    tier: "pause", flag: "🛑", title: `Keep off: ${stopped.length} stopped campaign${stopped.length > 1 ? "s" : ""}`,
    why: stopped.map(c => `${c.campaign} (CTR ${pct(c.ctr)} · CPC ${baht(c.cpc)} · ${bahtR(c.spend)}${c.lc < MIN_CLICKS ? " · small sample" : ""})`).join(" · "),
    action: `These hit the Pause rule and spent nothing in the last ${RECENT_DAYS} days of data. Leave them off, or relaunch only with new creative or a new objective.`,
  });

  // Instagram: best day and the trend into the last full day.
  if (igRows.length >= 2) {
    const best = igRows.reduce((a, b) => (b.reach > a.reach ? b : a));
    const full = igRows.slice(0, -1); // the last day is usually partial
    const last = full.at(-1), prev = full.at(-2);
    const change = prev && prev.reach > 0 ? (last.reach - prev.reach) / prev.reach : 0;
    const saves = sum(igRows, "saves");
    cards.push({
      tier: "ig", flag: "📸", title: change < 0 ? "IG: Reach is dropping, post today" : "IG: Keep the posting pace",
      why: `Best day ${best.d}: ${best.reach.toLocaleString("en-US")} reach, ${best.saves} saves. ` +
        (prev ? `${last.d} reach ${last.reach.toLocaleString("en-US")} (${change >= 0 ? "+" : ""}${pct(change)} vs ${prev.d}). ` : "") +
        `${saves} saves this period.`,
      action: change < 0
        ? "Post a Reel today to recover reach, and repeat the format of the best day's post."
        : "Reach is holding. Keep posting 5–7 times a week and reuse what drove the best day.",
    });
  }

  const counts = { scale: scale.length, optimise: optimise.length, watch: watch.length + spikes.length, pause: pause.length };
  return { cards, counts, spikes, target };
}
