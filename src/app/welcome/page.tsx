"use client";

// First run, straight after sign-up: the goal planner (components/plan).
import { PlannerPage } from "@/components/plan/PlannerPage";

export default function WelcomePage() {
  return <PlannerPage variant="first-run" />;
}
