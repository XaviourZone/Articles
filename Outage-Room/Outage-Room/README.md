# Outage Room — Fix the Microsoft 365 Outage

**Interactive incident simulation · By Yassin Xaviour · November 2026**

You are the on-call engineer on 12 November 2026. A routine network change goes out, Exchange Online servers start failing their health checks, and the cascade begins. Work the runbook to stop it and bring the world's email back.

## Play
https://xaviourzone.github.io/Articles/Outage-Room/

## The run (about 4 minutes)
1. **Clock in.** Badge scan, a handover note from the day shift, checklist, then the NOC monitors power on.
2. **Approve** the routine network change NC-1112 from the console and watch the server racks.
3. **Acknowledge** the SEV-1 page.
4. **Throttle the load balancer** (`lb admit 35`) to stop the cascade.
5. **Investigate:** list recent changes, compare them with the first failure, inspect the suspect.
6. **Roll back** NC-1112 through an emergency-change confirmation.
7. **Restore each region** (`region restore NAM`, or tap a red rack) and wait for it to warm up.
8. **Admit 100%**, drain the mail backlog and **resolve** the incident.
9. A short auto-playing story shows what really happened at Microsoft, then your results.

Every action is a real-looking console command. Tap a suggested command or type your own (`help` lists them). A guide bubble explains each step in plain language for beginners. Optional moves include a status update (honest or "all fine"), a security scan, and a "restart everything" trap.

## Tech
A single self-contained `index.html`: vanilla JavaScript, Canvas 2D animation, Web Audio and inline SVG icons, with Space Grotesk, Inter and JetBrains Mono from Google Fonts (system fonts are the fallback). No libraries and no build step.

It is a one-screen game with no page scrolling: on phones the live view sits on top with the mission bar and control dock at the bottom; on laptops it becomes a three-column dashboard. Light and dark themes.

## Accuracy note
This is an illustrative teaching model built from public reporting and Microsoft's status updates (incident MO1550821). Server counts, change IDs (NC-1112, CU-1031), health-check paths and recovery mechanics are simplified and are not Microsoft's real architecture or post-incident findings.
