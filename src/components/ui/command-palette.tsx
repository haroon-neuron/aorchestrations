"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Bot,
  Wrench,
  GitBranch,
  Database,
  BarChart3,
  Settings,
  Users,
  CreditCard,
  Home,
  Plus,
  FileText,
  Code,
  Sparkles,
  Layers,
  Gauge,
  Puzzle,
  Bell,
  HelpCircle,
  LogOut,
  Moon,
  Sun,
  Monitor,
  Zap,
} from "lucide-react";

interface CommandItem {
  id: string;
  title: string;
  description?: string;
  icon: React.ReactNode;
  category: string;
  action: () => void;
  shortcut?: string;
  badge?: string;
}

interface CommandPaletteProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export default function CommandPalette({
  open = false,
  onOpenChange,
}: CommandPaletteProps) {
  const [isOpen, setIsOpen] = useState(open);
  const [search, setSearch] = useState("");
  const router = useRouter();

  const handleOpenChange = useCallback((open: boolean) => {
    setIsOpen(open);
    onOpenChange?.(open);
    if (!open) {
      setSearch("");
    }
  }, [onOpenChange]);

  // Global keyboard shortcut
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handleOpenChange(!isOpen);
      }
      if (e.key === "Escape") {
        handleOpenChange(false);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [isOpen, handleOpenChange]);

  const commands: CommandItem[] = [
    // Navigation
    {
      id: "nav-dashboard",
      title: "Dashboard",
      description: "Go to main dashboard",
      icon: <Home className="h-4 w-4" />,
      category: "Navigation",
      action: () => router.push("/dashboard"),
    },
    {
      id: "nav-agents",
      title: "Agents",
      description: "Manage AI agents",
      icon: <Bot className="h-4 w-4" />,
      category: "Navigation",
      action: () => router.push("/dashboard/agents"),
    },
    {
      id: "nav-tools",
      title: "Tools",
      description: "Manage integration tools",
      icon: <Wrench className="h-4 w-4" />,
      category: "Navigation",
      action: () => router.push("/dashboard/tools"),
    },
    {
      id: "nav-workflows",
      title: "Workflows",
      description: "Manage workflows",
      icon: <GitBranch className="h-4 w-4" />,
      category: "Navigation",
      action: () => router.push("/dashboard/workflows"),
    },
    {
      id: "nav-knowledge",
      title: "Knowledge Base",
      description: "Manage knowledge base",
      icon: <Database className="h-4 w-4" />,
      category: "Navigation",
      action: () => router.push("/dashboard/knowledge"),
    },
    {
      id: "nav-analytics",
      title: "Analytics",
      description: "View analytics dashboard",
      icon: <BarChart3 className="h-4 w-4" />,
      category: "Navigation",
      action: () => router.push("/dashboard/analytics"),
    },

    // Quick Actions
    {
      id: "create-agent",
      title: "Create Agent",
      description: "Build a new AI agent",
      icon: <Bot className="h-4 w-4" />,
      category: "Quick Actions",
      action: () => router.push("/dashboard/agents/new"),
      shortcut: "⌘A",
    },
    {
      id: "create-tool",
      title: "Create Tool",
      description: "Build a new integration tool",
      icon: <Wrench className="h-4 w-4" />,
      category: "Quick Actions",
      action: () => router.push("/dashboard/tools/new"),
      shortcut: "⌘T",
    },
    {
      id: "create-workflow",
      title: "Create Workflow",
      description: "Build a new workflow",
      icon: <GitBranch className="h-4 w-4" />,
      category: "Quick Actions",
      action: () => router.push("/dashboard/workflows/new"),
      shortcut: "⌘W",
    },
    {
      id: "upload-docs",
      title: "Upload Documents",
      description: "Add documents to knowledge base",
      icon: <FileText className="h-4 w-4" />,
      category: "Quick Actions",
      action: () => router.push("/dashboard/knowledge/upload"),
      shortcut: "⌘U",
    },

    // Recent Items (would be dynamic in real app)
    {
      id: "recent-agent-1",
      title: "Customer Support Agent",
      description: "AI agent for handling customer inquiries",
      icon: <Bot className="h-4 w-4" />,
      category: "Recent",
      action: () => router.push("/dashboard/agents/customer-support"),
      badge: "Agent",
    },
    {
      id: "recent-tool-1",
      title: "Email Sender Tool",
      description: "Send emails via SMTP integration",
      icon: <Wrench className="h-4 w-4" />,
      category: "Recent",
      action: () => router.push("/dashboard/tools/email-sender"),
      badge: "Tool",
    },
    {
      id: "recent-workflow-1",
      title: "Lead Qualification Workflow",
      description: "Automated lead scoring and routing",
      icon: <GitBranch className="h-4 w-4" />,
      category: "Recent",
      action: () => router.push("/dashboard/workflows/lead-qualification"),
      badge: "Workflow",
    },

    // Settings & Admin
    {
      id: "settings-org",
      title: "Organization Settings",
      description: "Manage organization settings",
      icon: <Settings className="h-4 w-4" />,
      category: "Settings",
      action: () => router.push("/dashboard/admin/organization"),
    },
    {
      id: "settings-team",
      title: "Team Members",
      description: "Manage team members",
      icon: <Users className="h-4 w-4" />,
      category: "Settings",
      action: () => router.push("/dashboard/admin/team-members"),
    },
    {
      id: "settings-billing",
      title: "Billing",
      description: "Manage billing and subscriptions",
      icon: <CreditCard className="h-4 w-4" />,
      category: "Settings",
      action: () => router.push("/dashboard/admin/billing"),
    },

    // System Actions
    {
      id: "toggle-theme",
      title: "Toggle Theme",
      description: "Switch between light and dark mode",
      icon: <Moon className="h-4 w-4" />,
      category: "System",
      action: () => {
        // Theme toggle logic would go here
        console.log("Toggle theme");
      },
      shortcut: "⌘⇧T",
    },
    {
      id: "help",
      title: "Help & Support",
      description: "Get help and support",
      icon: <HelpCircle className="h-4 w-4" />,
      category: "System",
      action: () => {
        // Open help modal or navigate to help
        console.log("Open help");
      },
      shortcut: "?",
    },
  ];

  const filteredCommands = commands.filter((command) =>
    command.title.toLowerCase().includes(search.toLowerCase()) ||
    command.description?.toLowerCase().includes(search.toLowerCase()) ||
    command.category.toLowerCase().includes(search.toLowerCase())
  );

  const groupedCommands = filteredCommands.reduce((acc, command) => {
    if (!acc[command.category]) {
      acc[command.category] = [];
    }
    acc[command.category].push(command);
    return acc;
  }, {} as Record<string, CommandItem[]>);

  const handleSelect = (command: CommandItem) => {
    command.action();
    handleOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="p-0 max-w-2xl glass-card animate-scale-in">
        <Command className="bg-transparent border-0">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <CommandInput
              placeholder="Search commands, agents, tools, workflows..."
              value={search}
              onValueChange={setSearch}
              className="border-0 bg-transparent focus:ring-0"
            />
            <div className="ml-auto flex items-center space-x-2">
              <kbd className="pointer-events-none h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 hidden sm:flex">
                ESC
              </kbd>
            </div>
          </div>
          <CommandList className="max-h-96 custom-scrollbar">
            <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">
              No results found for "{search}"
            </CommandEmpty>
            
            {Object.entries(groupedCommands).map(([category, items]) => (
              <CommandGroup key={category} heading={category}>
                {items.map((command) => (
                  <CommandItem
                    key={command.id}
                    onSelect={() => handleSelect(command)}
                    className="flex items-center justify-between py-3 px-4 hover-lift cursor-pointer"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                        {command.icon}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-medium">{command.title}</span>
                          {command.badge && (
                            <Badge variant="secondary" className="text-xs">
                              {command.badge}
                            </Badge>
                          )}
                        </div>
                        {command.description && (
                          <p className="text-sm text-muted-foreground">
                            {command.description}
                          </p>
                        )}
                      </div>
                    </div>
                    {command.shortcut && (
                      <kbd className="pointer-events-none h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 hidden sm:flex">
                        {command.shortcut}
                      </kbd>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}