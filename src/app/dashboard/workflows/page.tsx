import React from "react";
import DashboardLayout from "@/components/dashboard/Layout";
import WorkflowBuilder from "@/components/dashboard/WorkflowBuilder";

export default function WorkflowsPage() {
  return (
    <DashboardLayout>
      <WorkflowBuilder />
    </DashboardLayout>
  );
}
