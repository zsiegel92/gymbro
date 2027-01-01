import type { ReactNode, Ref } from "react";
import type { Settings } from "@/lib/gym/schemas";
import type { Performance } from "@/lib/workouts/schemas";
import { SetEditor } from "./set-editor";
import {
  type ExerciseSummary,
  WorkoutExerciseCard,
} from "./workout-exercise-card";

export function WorkoutControls({
  active,
  value,
  onChange,
  upcoming,
  settings,
  picker,
  children,
  notice,
  error,
  onDone,
  ...shared
}: {
  active: ExerciseSummary;
  value: Performance;
  onChange: (value: Performance) => void;
  upcoming: ExerciseSummary | undefined;
  settings: Settings;
  picker: Ref<HTMLDivElement>;
  children: ReactNode;
  notice: string;
  error: string;
  sessionId: string;
  pending: boolean;
  onSelect: (id: string) => void;
  onDone: (value: Performance) => void;
}) {
  return (
    <>
      <div className="grid auto-cols-fr grid-flow-col gap-2 sm:gap-3">
        <WorkoutExerciseCard {...shared} {...active} current />
        {upcoming && (
          <WorkoutExerciseCard {...shared} {...upcoming} current={false} />
        )}
      </div>
      <section className="panel workout">
        {children}
        <div ref={picker} className="scroll-mt-4">
          <SetEditor
            settings={settings}
            value={value}
            onChange={onChange}
            pending={shared.pending}
            onDone={onDone}
          />
        </div>
        <p role="status">{notice}</p>
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  );
}
