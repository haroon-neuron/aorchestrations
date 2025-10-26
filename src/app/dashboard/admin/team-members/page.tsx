import React from "react";
import DashboardLayout from "@/components/dashboard/Layout";
import TeamManagement from "@/components/dashboard/TeamManagement";

export default function TeamMembersPage() {
  return (
    <DashboardLayout>
      <TeamManagement />
    </DashboardLayout>
  );
}
