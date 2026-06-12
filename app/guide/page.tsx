import type { Metadata } from "next";
import Link from "next/link";
import { AnatomySchematic } from "@/components/guide/AnatomySchematic";
import { ControlsReference } from "@/components/guide/ControlsReference";
import {
  Feature,
  K,
  M,
  P,
  Pm,
  Section,
  Step,
  Steps,
} from "@/components/guide/primitives";
import { body, palette } from "@/components/guide/guide-theme";

export const metadata: Metadata = {
  title: "How to Use",
  description:
    "A beginner's guide to the black hole observatory: how to read the image — shadow, photon ring, the lensed far side of the disk — and what every control on the site does.",
};

const CONTENTS = [
  { href: "#looking-at", label: "What you are looking at" },
  { href: "#reading", label: "Reading the picture" },
  { href: "#first-five", label: "Your first five minutes" },
  { href: "#rooms", label: "The other rooms" },
  { href: "#honesty", label: "What is real and what is simplified" },
  { href: "#controls", label: "Controls reference" },
];

export default function GuidePage() {
  return (
    <main
      style={{
        maxWidth: "1000px",
        margin: "0 auto",
        padding: "3rem 1.25rem 4rem",
        fontWeight: 300,
      }}
    >
      <nav
        style={{
          display: "flex",
          gap: "1.5rem",
          fontSize: "0.75rem",
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          marginBottom: "3rem",
        }}
      >
        <Link href="/" style={{ color: palette.muted, textDecoration: "none" }}>
          ← Observatory
        </Link>
        <Link href="/about" style={{ color: palette.muted, textDecoration: "none" }}>
          About
        </Link>
      </nav>

      <h1
        style={{
          fontWeight: 200,
          letterSpacing: "0.3em",
          fontSize: "1.6rem",
          margin: "0 0 1rem",
        }}
      >
        HOW TO USE
      </h1>
      <p style={{ ...body, color: palette.amber }}>
        A guide for visitors with no physics background. It explains what the
        observatory is showing you, why the picture looks the way it does, and
        what every control on this site actually does. Every term is defined
        the first time it appears.
      </p>

      <nav
        aria-label="Guide contents"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.6rem 1.4rem",
          margin: "1.6rem 0 0",
          maxWidth: "46rem",
        }}
      >
        {CONTENTS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            style={{
              color: palette.faint,
              fontSize: "0.72rem",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              textDecoration: "none",
              borderBottom: `1px solid ${palette.rule}`,
              paddingBottom: "0.15rem",
            }}
          >
            {item.label}
          </a>
        ))}
      </nav>

      <Section id="looking-at" title="What you are looking at">
        <P>
          Every pixel on the{" "}
          <Link href="/" style={{ color: palette.amber }}>
            observatory page
          </Link>{" "}
          is a ray of light, traced backward from your screen through genuinely
          curved spacetime — space and time treated as one fabric that mass
          bends — using the equation Einstein&rsquo;s general relativity
          prescribes for light. Where each ray ends up — swallowed by the hole,
          striking the glowing gas, or escaping to the stars — decides the
          color of that pixel. Nothing is painted on: the shadow, the arcs, and
          the rings are not drawn by an artist; they emerge from the
          calculation.
        </P>
        <Pm>
          Two units appear everywhere on this site. <K>M</K> is the natural
          length set by the hole&rsquo;s mass — for a hole the mass of the Sun,
          M is about 1.5 kilometers — and the{" "}
          <K>event horizon</K>, the surface of no return past which nothing,
          not even light, can come back out, sits at <M>2 M</M> (also written{" "}
          <M>1 rs</M>). <K>c</K> is the speed of light, and speeds here are
          given as fractions of it.
        </Pm>
      </Section>

      <Section id="reading" title="Reading the picture">
        <P>
          The image looks strange because near a black hole light does not
          travel in straight lines. Four features carry almost all of the
          physics.
        </P>

        <Feature
          title="The black disk is the shadow — bigger than the hole itself"
          why={
            <>
              Light does not need to aim straight at the hole to be lost. Any
              ray that passes within a critical miss distance — about{" "}
              <M>5.2 M</M>, compared with the horizon&rsquo;s <M>2 M</M> —
              gets bent so hard that it spirals in and is swallowed. So the
              hole blacks out a circle of sky roughly two and a half times
              wider than the horizon. You are not seeing the hole&rsquo;s
              surface; you are seeing every direction from which light could
              not reach you.
            </>
          }
        >
          The dark circle in the middle is called the shadow. It is not the
          event horizon — it is considerably larger.
        </Feature>

        <Feature
          title="The bright, lopsided ring is the gas disk — its bright side is coming toward you"
          why={
            <>
              The gas orbits at a good fraction of the speed of light — half of
              it, at the inner rim. Light from something moving that fast
              toward you gets concentrated in your direction and brightened,
              like a headlight; light from the receding side is spread away
              from you and dimmed. The same motion shifts the approaching
              side&rsquo;s color toward white and the receding side toward
              deep orange. The lopsidedness is not lighting design — it is the
              rotation of the disk, made visible.
            </>
          }
        >
          The glowing band is the <K>accretion disk</K>: a flat ring of hot gas
          spiraling around the hole. One side of it is dramatically brighter
          than the other.
        </Feature>

        <Feature
          title="The arc over the shadow is the far side of the disk — you are seeing behind the hole"
          why={
            <>
              The disk is flat, like a vinyl record seen nearly edge-on, so the
              far half should be hidden behind the hole. But light leaving the
              far side does not have to travel straight: gravity bends it up
              and over the top of the hole (and a thinner sliver under the
              bottom) and delivers it to your eye. You are literally looking
              behind the black hole. Drag the view up and down on the
              observatory page and watch the arc change with your viewing
              angle.
            </>
          }
        >
          A band of light appears to climb over the top of the shadow, as if
          the disk were wrapped around it.
        </Feature>

        <Feature
          title="The thin inner ring is light that orbited the hole before escaping"
          why={
            <>
              At <M>1.5</M> times the horizon radius, gravity can bend light
              into a complete circle — the <K>photon sphere</K> (a photon is a
              particle of light). Rays that pass just outside it wind around
              the hole one or more full times before escaping to your camera.
              That thin ring is a compressed, wrapped-around image of the
              whole sky, delivered after a complete lap of the hole.
            </>
          }
        >
          Switch on <M>Photon ring</M> in the observatory&rsquo;s control panel
          and the camera glides in close. Hugging the shadow&rsquo;s edge you
          will find a thin, sharp circle of light.
        </Feature>

        <AnatomySchematic />
      </Section>

      <Section id="first-five" title="Your first five minutes">
        <Steps>
          <Step n={1} title="Begin observing">
            On your first visit a card covers the view. Click{" "}
            <M>Begin observing</M> (or press Escape), then drag anywhere on the
            image. You are orbiting the camera around the hole; drag upward to
            rise above the plane of the disk and watch the arc over the shadow
            change shape.
          </Step>
          <Step n={2} title="Zoom with the scroll wheel">
            The <M>Camera r</M> readout in the top right shows your distance in
            units of M. Zoom in hard and it stops at <M>3.5 M</M> — just
            outside the region where light itself can circle the hole. The
            arrow keys also orbit, and <M>+</M> / <M>−</M> zoom, if you prefer
            the keyboard.
          </Step>
          <Step n={3} title="Slide Exposure">
            It works in photographic stops, like a real camera: each{" "}
            <M>+1.0 EV</M> doubles the brightness (range <M>−2.0</M> to{" "}
            <M>+2.0</M>). Pull it all the way down and only the brightest thing
            survives — the side of the disk coming toward you. Push it up to
            reveal the faint outer disk and the starfield.
          </Step>
          <Step n={4} title="Switch the accretion disk off">
            The <M>Accretion disk</M> toggle leaves just the stars — and the
            clearest proof that the lensing is real: stars near the shadow
            edge stretch and smear into arcs as their light bends around the
            hole. Drag slowly and watch them slide. Then switch the disk back
            on.
          </Step>
          <Step n={5} title="Switch Photon ring on">
            The camera glides in to <M>7.5 M</M> and reframes tightly on the
            shadow&rsquo;s edge; the <M>Integration</M> picker locks to{" "}
            <M>ultra</M> because resolving the ring takes every step the
            renderer can afford. Look for the thin bright circle hugging the
            shadow: light that orbited the hole completely before escaping.
            Toggle off to glide back out.
          </Step>
          <Step n={6} title="Slide Mass scale">
            From <M>×0.50</M> to <M>×4.00</M>, the hole grows and shrinks in
            the frame. A black hole has no other dial: double the mass and
            everything — horizon, shadow, disk — doubles in size, which to a
            camera is exactly the same as standing half as far away. The
            slider works precisely that way.
          </Step>
          <Step n={7} title="Pick an Integration preset">
            <M>low / medium / high / ultra</M> is how many steps each light ray
            may take through curved spacetime: 192, 384, 768, or 1536. The
            readout shows the count actually in use. Lower presets slightly
            soften the shadow&rsquo;s edge; that is the honest price of staying
            smooth on a weaker machine — and if the frame rate drops below 30,
            the renderer steps itself down automatically.
          </Step>
        </Steps>
      </Section>

      <Section id="rooms" title="The other rooms">
        <h3
          style={{
            fontWeight: 300,
            fontSize: "0.8rem",
            letterSpacing: "0.2em",
            textTransform: "uppercase",
            color: palette.ink,
            margin: "1.6rem 0 0.6rem",
          }}
        >
          Orbiter ( /orbiter )
        </h3>
        <P>
          A top-down map instead of a camera view. You release a small object —
          a test particle — at a chosen radius and sideways speed, and the page
          integrates its <K>geodesic</K>: the straightest possible path through
          curved spacetime, the route anything falling freely must follow.
          Three reference circles are drawn on the map: the horizon at{" "}
          <M>2 M</M>, the photon sphere at <M>3 M</M>, and the <K>ISCO</K> at{" "}
          <M>6 M</M> — the innermost stable circular orbit, the closest
          distance at which a circling object can survive a small nudge. Four
          preset buttons are worth trying in order:
        </P>
        <ul style={{ ...body, paddingLeft: "1.1rem", color: palette.muted }}>
          <li style={{ marginBottom: "0.8rem" }}>
            <K>Stable orbit</K> — released at <M>10 M</M> at exactly the
            circular speed. A clean, steady circle: the control case, so you
            can see what normal looks like before things get strange.
          </li>
          <li style={{ marginBottom: "0.8rem" }}>
            <K>Precessing rosette</K> — released at <M>14 M</M> slightly
            slower than circular, so the path opens into an ellipse. Around
            the Sun an ellipse retraces itself; near a black hole the point of
            closest approach creeps forward on every loop, so the orbit never
            closes and traces a flower instead. The readout measures the creep
            per loop and compares it with the textbook prediction — this is
            the same effect the Mercury row on the proofs page checks against
            reality.
          </li>
          <li style={{ marginBottom: "0.8rem" }}>
            <K>ISCO knife-edge</K> — released at <M>5.98 M</M>, a hair inside
            the 6 M line, at the local circular speed. Inside the ISCO no
            circle can survive a disturbance, so the path balances on the edge
            — hugging the circle turn after turn — until the tiniest numerical
            nudge finally tips it. The balancing act is the physics; which way
            it falls is rounding error.
          </li>
          <li style={{ marginBottom: "0.8rem" }}>
            <K>Plunge</K> — released at <M>8 M</M> at less than a third of the
            circular speed: far too slow to stay up. It crosses the ISCO, then
            the photon sphere, then the horizon, and the readout reports{" "}
            <M>CAPTURED</M>. Past <M>2 M</M> nothing can save it — turning
            around would require moving faster than light.
          </li>
        </ul>
        <Pm>
          After the presets, experiment freely: <M>Radius r</M> runs from{" "}
          <M>2.5</M> to <M>40 M</M> and <M>Tangential v</M> from <M>0.01</M>{" "}
          to <M>0.99 c</M>. <M>Set circular v</M> dials in the perfect-circle
          speed for the current radius (it greys out at <M>3 M</M> and below,
          where no circular orbit exists), and <M>Replay</M> redraws the orbit.
        </Pm>

        <h3
          style={{
            fontWeight: 300,
            fontSize: "0.8rem",
            letterSpacing: "0.2em",
            textTransform: "uppercase",
            color: palette.ink,
            margin: "2rem 0 0.6rem",
          }}
        >
          Time ( /time )
        </h3>
        <P>
          Two clock dials run side by side: one far from the hole, one held in
          place at a radius you choose. This is <K>time dilation</K> — deep in
          strong gravity, clocks genuinely tick slower than clocks far away.
          Not an illusion, not a malfunction: less time actually passes.
        </P>
        <P>
          The experiment: drag the <M>Radius r</M> slider toward the horizon.
          It runs from <M>10 rs</M> down to <M>1.0001 rs</M>, where{" "}
          <M>rs</M> is the horizon radius, and the typed line beneath converts
          the clock ratio into plain terms. At the starting position,{" "}
          <M>3 rs</M> (the ISCO), one year near the hole is about{" "}
          <M>1.22</M> years outside. At <M>1.5 rs</M> it is about{" "}
          <M>1.73</M>. At the far end of the slider, <M>1.0001 rs</M>, one
          year here becomes about <M>100 years</M> outside — and watch the
          near clock visibly crawl while the far one spins. <M>Reset clocks</M>{" "}
          zeros both dials so you can time the gap yourself.
        </P>
        <Pm>
          The page is honest about a subtlety: this ratio is for an observer
          hovering at fixed radius, which takes ever more thrust as you
          approach the horizon. An orbiting observer&rsquo;s clock runs slower
          still, and below the horizon hovering is impossible outright.
        </Pm>

        <h3
          style={{
            fontWeight: 300,
            fontSize: "0.8rem",
            letterSpacing: "0.2em",
            textTransform: "uppercase",
            color: palette.ink,
            margin: "2rem 0 0.6rem",
          }}
        >
          Proofs ( /proofs )
        </h3>
        <P>
          The page that keeps the rest of the site honest. Each row computes a
          number live in your browser tab, using the same physics code that
          draws the observatory, and compares it against the exact answer
          general relativity predicts. <K>Analytic</K> is the textbook value,{" "}
          <K>Computed</K> is what your tab just produced, and a ✓ means they
          agree within the stated tolerance. Row by row:
        </P>
        <ul style={{ ...body, paddingLeft: "1.1rem", color: palette.muted }}>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Photon sphere radius</K> — light aimed sideways at{" "}
            <M>3 M</M> really does circle the hole, staying on that knife-edge
            for two full laps.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Critical impact parameter</K> — a ray&rsquo;s{" "}
            <K>impact parameter</K>, written <M>b</M>, is its miss distance:
            how far off-center it is aimed at the hole. By tracing real rays
            and bisecting on their fate, the capture-or-escape boundary lands
            at <M>3√3 M ≈ 5.196 M</M> — the critical miss distance that sets
            the size of the shadow you saw on the observatory page.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Light deflection at b = 50 M</K> — a ray passing well clear of
            the hole bends by almost exactly Einstein&rsquo;s famous{" "}
            <M>4M/b</M>; the tolerance is loose here because the formula
            itself is only a first approximation this close.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Light deflection at b = 200 M</K> — the same comparison farther
            out, and the gap to the formula shrinks just as the theory says it
            should.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Light deflection at b = 1000 M</K> — agreement to a fraction of
            a percent with the same formula that, applied at the edge of the
            Sun, gave the 1.75 arcseconds measured during the 1919 eclipse.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Innermost stable circular orbit</K> — nudged orbits stay
            bounded at <M>6.5 M</M> and plunge at <M>5.5 M</M>, pinning the
            cliff edge to <M>6 M</M>: the reason the gas disk has an inner
            rim.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Perihelion advance (a ≈ 100 M)</K> — the forward creep of a
            simulated orbit&rsquo;s closest point matches an independent exact
            calculation to half a percent.
          </li>
          <li style={{ marginBottom: "0.65rem" }}>
            <K>Mercury&rsquo;s perihelion advance</K> — the same orbit code
            that draws this site, fed Mercury&rsquo;s real orbit and the
            Sun&rsquo;s real mass, predicts the tiny extra wobble in
            Mercury&rsquo;s orbit — 43 arcseconds per century, about a
            hundredth of a degree — and gets the measured answer, the
            calculation that first confirmed general relativity in 1915.
          </li>
        </ul>
      </Section>

      <Section id="honesty" title="What is real and what is simplified">
        <P>
          The real part is the light and the motion. Light paths and orbits
          are computed by numerically integrating the genuine equations of
          general relativity — the shadow, the arcs, the lensed far side of
          the disk, and the photon ring all emerge from that calculation, and
          the brightness asymmetry of the disk comes from the actual redshift
          formula for orbiting gas. The clock ratio on the time page is exact,
          and the proofs page re-derives the classic results live so you do
          not have to take any of this on trust.
        </P>
        <P>
          The simplifications: the hole here does not spin, while real
          astrophysical black holes generally do — spin drags spacetime
          around with it, pulls the disk&rsquo;s inner edge closer, and skews
          the shadow, none of which is modeled. The disk is an idealized,
          razor-thin sheet from <M>6 M</M> to <M>18 M</M>, with no thickness,
          turbulence, or magnetic fields. The brightness boost of the
          approaching side uses a standard shortcut that slightly understates
          the true contrast between the bright and dim sides — the about page
          states the exact factors — and the colors come from a designed
          blackbody-like ramp rather than a true spectrum. The starry background is procedural noise, not a star
          catalog — it exists so you can see the lensing, not for navigation.
          And the real-time renderer takes fixed-size steps for speed, while a
          slower reference integrator with adaptive steps anchors the test
          suite.
        </P>
        <Pm>
          In short: where the light goes is computed honestly for a
          non-spinning hole; the simplifications are in what is glowing and
          how its color is painted. The{" "}
          <Link href="/about" style={{ color: palette.amber }}>
            about page
          </Link>{" "}
          keeps the full ledger, with references.
        </Pm>
      </Section>

      <Section id="controls" title="Controls reference">
        <ControlsReference />
      </Section>

      <p
        style={{
          color: palette.faint,
          fontSize: "0.78rem",
          lineHeight: 1.6,
          maxWidth: "46rem",
          marginTop: "1rem",
        }}
      >
        Ready?{" "}
        <Link href="/" style={{ color: palette.muted }}>
          Return to the observatory
        </Link>{" "}
        — or see the{" "}
        <Link href="/about" style={{ color: palette.muted }}>
          about page
        </Link>{" "}
        for the precise statement of what is exact, what is approximated, and
        the references behind it all.
      </p>
    </main>
  );
}
