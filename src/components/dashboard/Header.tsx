"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import CommandPalette from "@/components/ui/command-palette";
import BreadcrumbNavigation from "@/components/ui/breadcrumb-navigation";
import { ThemeToggle } from "@/components/ui/theme-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Search,
  Bell,
  Plus,
  Settings,
  User,
  LogOut,
  HelpCircle,
  Sparkles,
  Bot,
  Wrench,
  GitBranch,
  Database,
  Menu,
  ChevronDown,
  Activity,
  Clock,
  CheckCircle,
  AlertTriangle,
  Zap,
} from "lucide-react";

interface HeaderProps {
  className?: string;
  onMenuClick?: () => void;
  showMobileMenu?: boolean;
}

export default function Header({
  className = "",
  onMenuClick,
  showMobileMenu = false,
}: HeaderProps) {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const notifications = [
    {
      id: "1",
      title: "Workflow completed",
      description: "Lead Qualification workflow finished successfully",
      time: "2 minutes ago",
      type: "success",
      read: false,
    },
    {
      id: "2",
      title: "New team member joined",
      description: "Sarah Wilson has joined your organization",
      time: "1 hour ago",
      type: "info",
      read: false,
    },
    {
      id: "3",
      title: "API usage warning",
      description: "You've used 85% of your monthly API quota",
      time: "3 hours ago",
      type: "warning",
      read: true,
    },
    {
      id: "4",
      title: "Agent deployment failed",
      description: "Customer Support Agent failed to deploy",
      time: "5 hours ago",
      type: "error",
      read: true,
    },
  ];

  const quickActions = [
    {
      id: "agent",
      title: "Create Agent",
      description: "Build a new AI agent",
      icon: <Bot className="h-4 w-4" />,
      shortcut: "⌘A",
      href: "/dashboard/agents/new",
    },
    {
      id: "tool",
      title: "Create Tool",
      description: "Build a new integration tool",
      icon: <Wrench className="h-4 w-4" />,
      shortcut: "⌘T",
      href: "/dashboard/tools/new",
    },
    {
      id: "workflow",
      title: "Create Workflow",
      description: "Build a new workflow",
      icon: <GitBranch className="h-4 w-4" />,
      shortcut: "⌘W",
      href: "/dashboard/workflows/new",
    },
    {
      id: "knowledge",
      title: "Upload Documents",
      description: "Add to knowledge base",
      icon: <Database className="h-4 w-4" />,
      shortcut: "⌘U",
      href: "/dashboard/knowledge/upload",
    },
  ];

  const unreadCount = notifications.filter((n) => !n.read).length;

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "success":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "warning":
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case "error":
        return <AlertTriangle className="h-4 w-4 text-red-500" />;
      default:
        return <Activity className="h-4 w-4 text-blue-500" />;
    }
  };

  return (
    <>
      <header className={`glass-nav sticky top-0 z-50 ${className}`}>
        <div className="flex h-16 items-center px-4 gap-4">
          {/* Mobile Menu Button */}
          {showMobileMenu && (
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden touch-target"
              onClick={onMenuClick}
            >
              <Menu className="h-5 w-5" />
            </Button>
          )}

          {/* Logo */}
          <div className="flex items-center space-x-2">
            <div className="relative">
              <Sparkles className="h-6 w-6 text-primary animate-pulse-glow" />
            </div>
            <span className="font-semibold text-lg hidden sm:block bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
              SynapseAI
            </span>
          </div>

          {/* Breadcrumb Navigation */}
          <div className="hidden md:block">
            <BreadcrumbNavigation />
          </div>

          {/* Search */}
          <div className="flex-1 max-w-md ml-auto md:ml-0">
            <Button
              variant="outline"
              className="w-full justify-start text-muted-foreground glass hover-lift"
              onClick={() => setCommandPaletteOpen(true)}
            >
              <Search className="mr-2 h-4 w-4" />
              <span className="hidden sm:inline">
                Search agents, tools, workflows...
              </span>
              <span className="sm:hidden">Search...</span>
              <kbd className="pointer-events-none ml-auto hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
                <span className="text-xs">⌘</span>K
              </kbd>
            </Button>
          </div>

          {/* Quick Actions */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="hover-lift animate-fade-in">
                <Plus className="mr-2 h-4 w-4" />
                <span className="hidden sm:inline">Create</span>
                <ChevronDown className="ml-2 h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 glass-card animate-slide-up">
              <DropdownMenuLabel className="flex items-center">
                <Zap className="mr-2 h-4 w-4" />
                Quick Actions
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {quickActions.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  className="flex items-center justify-between hover-lift cursor-pointer"
                  onClick={() => window.location.href = action.href}
                >
                  <div className="flex items-center space-x-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                      {action.icon}
                    </div>
                    <div>
                      <p className="font-medium">{action.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {action.description}
                      </p>
                    </div>
                  </div>
                  <kbd className="pointer-events-none h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 hidden sm:flex">
                    {action.shortcut}
                  </kbd>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Notifications */}
          <Sheet open={notificationsOpen} onOpenChange={setNotificationsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="relative touch-target hover-lift">
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <Badge
                    variant="destructive"
                    className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs animate-pulse-glow"
                  >
                    {unreadCount}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent className="glass-card">
              <SheetHeader>
                <SheetTitle className="flex items-center">
                  <Bell className="mr-2 h-5 w-5" />
                  Notifications
                </SheetTitle>
                <SheetDescription>
                  Stay updated with your latest activities
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4 custom-scrollbar">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`flex items-start space-x-3 p-3 rounded-lg border hover-lift transition-all duration-200 ${
                      !notification.read ? "glass bg-muted/20" : "bg-muted/10"
                    }`}
                  >
                    {getNotificationIcon(notification.type)}
                    <div className="flex-1 space-y-1">
                      <p className="font-medium text-sm">{notification.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {notification.description}
                      </p>
                      <div className="flex items-center space-x-2">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                          {notification.time}
                        </span>
                        {!notification.read && (
                          <Badge variant="secondary" className="text-xs">
                            New
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                <div className="pt-4">
                  <Button variant="outline" className="w-full hover-lift">
                    View All Notifications
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>

          {/* Theme Toggle */}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="hover-lift">
                  <ThemeToggle />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                Toggle theme
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="relative h-8 w-8 rounded-full hover-lift">
                <Avatar className="h-8 w-8">
                  <AvatarImage src="https://api.dicebear.com/7.x/avataaars/svg?seed=John" />
                  <AvatarFallback>JD</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56 glass-card animate-slide-up" align="end" forceMount>
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">John Doe</p>
                  <p className="text-xs leading-none text-muted-foreground">
                    john.doe@company.com
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="hover-lift cursor-pointer">
                <User className="mr-2 h-4 w-4" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem className="hover-lift cursor-pointer">
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuItem className="hover-lift cursor-pointer">
                <HelpCircle className="mr-2 h-4 w-4" />
                Help & Support
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="hover-lift cursor-pointer text-destructive">
                <LogOut className="mr-2 h-4 w-4" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Command Palette */}
      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
      />
    </>
  );
}