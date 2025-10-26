import React from "react";
import DashboardLayout from "@/components/dashboard/Layout";
import AgentBuilder from "@/components/dashboard/AgentBuilder";

export default function AgentsPage() {
  return (
    <DashboardLayout>
      <AgentBuilder />
    </DashboardLayout>
  );
}
