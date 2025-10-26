import React from "react";
import DashboardLayout from "@/components/dashboard/Layout";
import WorkflowBuilder from "@/components/dashboard/WorkflowBuilder";

export default function WorkflowBuilderPage() {
  return (
    <DashboardLayout>
      <WorkflowBuilder />
    </DashboardLayout>
  );
}
