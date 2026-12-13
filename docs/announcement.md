# SketchForge Solar Planner: announcement drafts

Ready-to-paste posts. Pick the version that fits the site, and upload the video
directly where the site allows it (Reddit, Mastodon, Bluesky, LinkedIn): native
video gets far more views than a link.

- Live demo: https://solarplanner.jonesst2608.workers.dev
- Repo: https://github.com/stevej2608/SolarPlanner-3D
- Video (upload this): `docs/media/solar-planner-demo.mp4` (1.6 MB)
- Video link, for sites that can't take uploads:
  https://github.com/stevej2608/SolarPlanner-3D/raw/main/docs/media/solar-planner-demo.mp4
- GIF for READMEs and forums that only take images:
  `docs/media/solar-planner-demo-small.gif` (3.9 MB). The full GIF (8.7 MB) is
  over the limit on many forums.

---

## 1. Forum / Reddit post (r/SolarDIY, r/solar, DIY Solar Forum, Navitron)

**Title:** I built a free, open-source tool to check roof shading and panel yield in 3D, in the browser. Looking for feedback

Before putting panels on my roof I wanted to know which faces actually get the
sun, how much the trees and chimney take away, and what a given layout would
make each month. I couldn't find a free tool that did all of that with a 3D
model of *my* site, so I built one.

**SketchForge Solar Planner** lets you:

- Block out the house, roof, neighbouring buildings and trees in 3D, or import an STL
- Set your location and north, then scrub through the day and year to watch real shadows move
- Press **Analyse roof** to get a shading heat map and monthly kWh/m² for every roof face
- Place panels (flush or on tilt frames) and get annual and monthly kWh, kWp, kWh/kWp and shading loss
- Use **Best angle** to sweep tilt and direction with shading included, for the year, winter or summer
- Export the monthly figures to CSV

It runs in the browser, needs no account, and keeps projects on your own
machine. Climate data comes from NASA POWER, and the test suite checks the
results against PVGIS for reference sites. There's a one-click demo project, so
you can try it without modelling anything.

[video]

**Try it:** https://solarplanner.jonesst2608.workers.dev
**Code (AGPLv3):** https://github.com/stevej2608/SolarPlanner-3D

The figures are estimates for comparing roof faces and layouts. They aren't a
replacement for an installer's survey.

What I'd most like to hear:

1. If you already have panels: model your roof and tell me how close the monthly kWh is to what you actually generate.
2. Was anything confusing when you set up the site or placed panels?
3. What would stop you using this instead of PVGIS or an installer's quote tool?

Bug reports and ideas are welcome here or on GitHub.

---

## 2. Show HN

**Title:** Show HN: Solar Planner – 3D roof shading and panel yield in the browser

**URL:** https://solarplanner.jonesst2608.workers.dev

**First comment:**

I wanted to know which parts of my roof get the sun before buying panels, and
how much trees and a chimney would cost me. PVGIS is great but treats a roof as
one unshaded plane, so I added a solar planner to SketchForge, an open-source
local-first 3D editor.

You block out the site in 3D (or import an STL), set the location and north,
and it:

- finds the planar faces of every mesh (tilt, azimuth, area)
- ray traces sun positions and sky directions against the whole scene in a web
  worker, giving a per-face heat map and monthly kWh/m²
- computes yield per panel from each panel's own surface and plane, with
  temperature, glass reflection and system losses
- sweeps tilt and direction in 5° steps, shading included, to find the best
  angle for the year or a season

Sun position uses the NOAA equations; irradiance is a clear-sky profile scaled
to NASA POWER monthly data, split into beam, diffuse and ground-reflected
light. Unit tests compare results against PVGIS for reference sites.

There's no account or backend: projects stay in browser storage, and the only
outside call is a one-off NASA POWER fetch per site. It's TypeScript, React and
three.js, AGPLv3. There are also Docker and desktop builds.

Code: https://github.com/stevej2608/SolarPlanner-3D

I'd especially like feedback from anyone who can compare the numbers against
a real system's generation.

---

## 3. Short post (Mastodon, Bluesky, LinkedIn)

I've released SketchForge Solar Planner: model your house in 3D, watch the
shadows move through the year, see which roof faces get the sun, place panels
and get monthly kWh. Free, open source, runs in the browser, no account.

Try it: https://solarplanner.jonesst2608.workers.dev
Code: https://github.com/stevej2608/SolarPlanner-3D

Feedback welcome, especially if you can compare it with your real generation.

#solar #solarpower #opensource #DIY #renewables

[video]
