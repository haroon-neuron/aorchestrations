"use client";

import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Grid3X3,
  List,
  Grid2X2,
  LayoutGrid,
  Settings2,
  SortAsc,
  SortDesc,
  Filter,
} from "lucide-react";

export type ViewMode = "grid" | "list" | "compact" | "cards";
export type SortOrder = "asc" | "desc";
export type SortField = "name" | "created" | "updated" | "status" | "type";

interface ViewToggleProps {
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  sortField?: SortField;
  sortOrder?: SortOrder;
  onSortChange?: (field: SortField, order: SortOrder) => void;
  showFilters?: boolean;
  onFiltersClick?: () => void;
  className?: string;
  persistKey?: string; // Key for localStorage persistence
}

const viewModeIcons = {
  grid: Grid3X3,
  list: List,
  compact: Grid2X2,
  cards: LayoutGrid,
};

const viewModeLabels = {
  grid: "Grid View",
  list: "List View",
  compact: "Compact View",
  cards: "Card View",
};

const sortFieldLabels = {
  name: "Name",
  created: "Created Date",
  updated: "Last Updated",
  status: "Status",
  type: "Type",
};

export default function ViewToggle({
  viewMode = "grid",
  onViewModeChange,
  sortField = "name",
  sortOrder = "asc",
  onSortChange,
  showFilters = true,
  onFiltersClick,
  className = "",
  persistKey,
}: ViewToggleProps) {
  const [currentViewMode, setCurrentViewMode] = useState<ViewMode>(viewMode);
  const [currentSortField, setCurrentSortField] = useState<SortField>(sortField);
  const [currentSortOrder, setSortOrder] = useState<SortOrder>(sortOrder);

  // Load preferences from localStorage on mount
  useEffect(() => {
    if (persistKey && typeof window !== "undefined") {
      const saved = localStorage.getItem(`viewPrefs_${persistKey}`);
      if (saved) {
        try {
          const prefs = JSON.parse(saved);
          if (prefs.viewMode) setCurrentViewMode(prefs.viewMode);
          if (prefs.sortField) setCurrentSortField(prefs.sortField);
          if (prefs.sortOrder) setSortOrder(prefs.sortOrder);
        } catch (error) {
          console.warn("Failed to parse saved view preferences:", error);
        }
      }
    }
  }, [persistKey]);

  // Save preferences to localStorage when they change
  useEffect(() => {
    if (persistKey && typeof window !== "undefined") {
      const prefs = {
        viewMode: currentViewMode,
        sortField: currentSortField,
        sortOrder: currentSortOrder,
      };
      localStorage.setItem(`viewPrefs_${persistKey}`, JSON.stringify(prefs));
    }
  }, [currentViewMode, currentSortField, currentSortOrder, persistKey]);

  const handleViewModeChange = (mode: ViewMode) => {
    setCurrentViewMode(mode);
    onViewModeChange?.(mode);
  };

  const handleSortChange = (field: SortField) => {
    const newOrder = field === currentSortField && currentSortOrder === "asc" ? "desc" : "asc";
    setCurrentSortField(field);
    setSortOrder(newOrder);
    onSortChange?.(field, newOrder);
  };

  const CurrentViewIcon = viewModeIcons[currentViewMode];
  const SortIcon = currentSortOrder === "asc" ? SortAsc : SortDesc;

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      {/* View Mode Toggle */}
      <div className="flex items-center rounded-md border bg-background p-1">
        {Object.entries(viewModeIcons).map(([mode, Icon]) => (
          <TooltipProvider key={mode}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={currentViewMode === mode ? "secondary" : "ghost"}
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => handleViewModeChange(mode as ViewMode)}
                >
                  <Icon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {viewModeLabels[mode as ViewMode]}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ))}
      </div>

      {/* Sort Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-9">
            <SortIcon className="mr-2 h-4 w-4" />
            <span className="hidden sm:inline">
              {sortFieldLabels[currentSortField]}
            </span>
            <span className="sm:hidden">Sort</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {Object.entries(sortFieldLabels).map(([field, label]) => (
            <DropdownMenuItem
              key={field}
              onClick={() => handleSortChange(field as SortField)}
              className="flex items-center justify-between"
            >
              <span>{label}</span>
              {currentSortField === field && (
                <SortIcon className="h-4 w-4" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Filters Button */}
      {showFilters && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                onClick={onFiltersClick}
              >
                <Filter className="mr-2 h-4 w-4" />
                <span className="hidden sm:inline">Filters</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Advanced Filters
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      {/* View Settings */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0">
            <Settings2 className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>View Settings</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            Customize Columns
          </DropdownMenuItem>
          <DropdownMenuItem>
            Reset to Default
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            Export View
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// Hook for using view preferences
export function useViewPreferences(persistKey: string) {
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`viewPrefs_${persistKey}`);
      if (saved) {
        try {
          const prefs = JSON.parse(saved);
          if (prefs.viewMode) setViewMode(prefs.viewMode);
          if (prefs.sortField) setSortField(prefs.sortField);
          if (prefs.sortOrder) setSortOrder(prefs.sortOrder);
        } catch (error) {
          console.warn("Failed to parse saved view preferences:", error);
        }
      }
    }
  }, [persistKey]);

  const updatePreferences = (updates: Partial<{
    viewMode: ViewMode;
    sortField: SortField;
    sortOrder: SortOrder;
  }>) => {
    if (updates.viewMode) setViewMode(updates.viewMode);
    if (updates.sortField) setSortField(updates.sortField);
    if (updates.sortOrder) setSortOrder(updates.sortOrder);

    if (typeof window !== "undefined") {
      const currentPrefs = {
        viewMode,
        sortField,
        sortOrder,
        ...updates,
      };
      localStorage.setItem(`viewPrefs_${persistKey}`, JSON.stringify(currentPrefs));
    }
  };

  return {
    viewMode,
    sortField,
    sortOrder,
    updatePreferences,
  };
}