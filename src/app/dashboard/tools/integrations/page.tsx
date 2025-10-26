import React from "react";
import DashboardLayout from "@/components/dashboard/Layout";
import IntegrationSettings from "@/components/dashboard/IntegrationSettings";

export default function APIIntegrationsPage() {
  return (
    <DashboardLayout>
      <IntegrationSettings />
    </DashboardLayout>
  );
}
