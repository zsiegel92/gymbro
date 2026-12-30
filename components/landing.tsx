import {
  Activity,
  ArrowDownRight,
  Dumbbell,
  ListOrdered,
  Target,
} from "lucide-react";
import Image from "next/image";
import type { MuscleGroup } from "@/lib/gym/schemas";

export function Landing({ muscles }: { muscles: MuscleGroup[] }) {
  return (
    <main className="shell">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <Activity size={16} /> Personal training log
          </span>
          <h1>
            Your gym.
            <br />
            <em>Your next set.</em>
          </h1>
          <p>
            Set up your equipment, log your work, and pick up with a workout
            queue that knows what you trained last.
          </p>
          <a href="#muscles" className="hero-link">
            Explore muscle groups <ArrowDownRight size={18} />
          </a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <Image
            src="/brand/hero.svg"
            alt=""
            width={256}
            height={256}
            unoptimized
          />
        </div>
      </section>
      <section className="features" aria-label="Training features">
        <article className="panel">
          <Dumbbell size={22} />
          <h2>Set up your gym</h2>
          <p>
            Define your equipment, its weight increments, and the exercises you
            use.
          </p>
        </article>
        <article className="panel">
          <ListOrdered size={22} />
          <h2>Train in rotation</h2>
          <p>
            Put recovered exercises in order using your muscle group priorities.
          </p>
        </article>
        <article className="panel">
          <Target size={22} />
          <h2>Build on your last set</h2>
          <p>
            Start with your previous numbers and track when it’s time to go up.
          </p>
        </article>
      </section>
      <section className="reference" id="muscles">
        <h2>Muscle groups</h2>
        <div className="muscle-grid">
          {muscles.map((group) => (
            <article className="muscle-card panel" key={group.id}>
              <Image
                unoptimized
                src={group.image}
                alt=""
                width={144}
                height={144}
              />
              <strong>{group.name}</strong>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
