"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Home,
  Bot,
  Wrench,
  GitBranch,
  Database,
  BarChart3,
  Settings,
  Users,
  CreditCard,
  ChevronRight,
} from "lucide-react";

interface BreadcrumbItem {
  label: string;
  href?: string;
  icon?: React.ReactNode;
}

interface BreadcrumbNavigationProps {
  className?: string;
  items?: BreadcrumbItem[];
}

export default function BreadcrumbNavigation({
  className,
  items,
}: BreadcrumbNavigationProps) {
  const pathname = usePathname();

  // Route to icon mapping
  const routeIcons: Record<string, React.ReactNode> = {
    dashboard: <Home className="h-4 w-4" />,
    agents: <Bot className="h-4 w-4" />,
    tools: <Wrench className="h-4 w-4" />,
    workflows: <GitBranch className="h-4 w-4" />,
    knowledge: <Database className="h-4 w-4" />,
    analytics: <BarChart3 className="h-4 w-4" />,
    admin: <Settings className="h-4 w-4" />,
    organization: <Settings className="h-4 w-4" />,
    "team-members": <Users className="h-4 w-4" />,
    billing: <CreditCard className="h-4 w-4" />,
  };

  // Route to label mapping
  const routeLabels: Record<string, string> = {
    dashboard: "Dashboard",
    agents: "Agents",
    tools: "Tools",
    workflows: "Workflows",
    knowledge: "Knowledge Base",
    analytics: "Analytics",
    admin: "Admin",
    organization: "Organization",
    "team-members": "Team Members",
    billing: "Billing",
    builder: "Builder",
    integrations: "Integrations",
    new: "New",
    edit: "Edit",
  };

  // Generate breadcrumb items from pathname if not provided
  const generateBreadcrumbs = (): BreadcrumbItem[] => {
    if (items) return items;

    const pathSegments = pathname.split("/").filter(Boolean);
    const breadcrumbs: BreadcrumbItem[] = [];

    // Always start with home
    breadcrumbs.push({
      label: "Home",
      href: "/dashboard",
      icon: <Home className="h-4 w-4" />,
    });

    let currentPath = "";
    pathSegments.forEach((segment, index) => {
      currentPath += `/${segment}`;
      
      // Skip the first 'dashboard' segment as we already have home
      if (segment === "dashboard" && index === 0) return;

      const label = routeLabels[segment] || segment.charAt(0).toUpperCase() + segment.slice(1);
      const icon = routeIcons[segment];
      
      // Don't add href for the last item (current page)
      const isLast = index === pathSegments.length - 1;
      
      breadcrumbs.push({
        label,
        href: isLast ? undefined : currentPath,
        icon,
      });
    });

    return breadcrumbs;
  };

  const breadcrumbItems = generateBreadcrumbs();

  if (breadcrumbItems.length <= 1) {
    return null; // Don't show breadcrumbs if there's only home
  }

  return (
    <div className={cn("flex items-center space-x-1 text-sm text-muted-foreground", className)}>
      <Breadcrumb>
        <BreadcrumbList>
          {breadcrumbItems.map((item, index) => (
            <React.Fragment key={index}>
              <BreadcrumbItem>
                {item.href ? (
                  <BreadcrumbLink asChild>
                    <Link
                      href={item.href}
                      className="flex items-center space-x-1 hover:text-foreground transition-colors"
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage className="flex items-center space-x-1 font-medium text-foreground">
                    {item.icon}
                    <span>{item.label}</span>
                  </BreadcrumbPage>
                )}
              </BreadcrumbItem>
              {index < breadcrumbItems.length - 1 && (
                <BreadcrumbSeparator>
                  <ChevronRight className="h-4 w-4" />
                </BreadcrumbSeparator>
              )}
            </React.Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}