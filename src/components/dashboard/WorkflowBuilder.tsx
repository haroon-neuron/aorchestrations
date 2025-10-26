"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import ReactFlow, {
  Node,
  Edge,
  addEdge,
  useNodesState,
  useEdgesState,
  Controls,
  MiniMap,
  Background,
  Connection,
  NodeTypes,
  EdgeTypes,
  ReactFlowProvider,
  Panel,
  useReactFlow,
} from "reactflow";
import "reactflow/dist/style.css";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  Bot,
  Wrench,
  GitBranch,
  Play,
  Save,
  Settings,
  Plus,
  Trash2,
  Copy,
  Eye,
  Zap,
  Clock,
  Users,
  CheckCircle,
  AlertTriangle,
  Pause,
  RotateCcw,
  ArrowRight,
  Workflow,
  Code,
  Database,
  MessageSquare,
  Timer,
  Repeat,
  Split,
  Merge,
  Filter,
  UserCheck,
  Sparkles
} from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { useWebSocket } from "@/lib/websocket";
import { apiClient } from "@/lib/api";

interface WorkflowBuilderProps {
  initialWorkflowData?: WorkflowData;
  workflowId?: string;
  onSave?: (workflowData: WorkflowData) => void;
  onTest?: (workflowData: WorkflowData) => void;
  onDeploy?: (workflowData: WorkflowData) => void;
}

interface WorkflowData {
  id?: string;
  name: string;
  description: string;
  isActive: boolean;
  settings?: any;
  steps: WorkflowStep[];
}

interface WorkflowStep {
  id: string;
  type: 'AGENT' | 'TOOL' | 'CONDITION' | 'HUMAN_APPROVAL' | 'PARALLEL' | 'LOOP' | 'START' | 'END';
  name: string;
  order: number;
  agentId?: string;
  toolId?: string;
  config: any;
  conditions?: any;
  nextSteps?: string[];
  position: { x: number; y: number };
}

interface WorkflowExecution {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'PAUSED';
  startedAt: Date;
  completedAt?: Date;
  currentStep?: string;
  stepResults: Record<string, any>;
  error?: string;
}

const defaultWorkflowData: WorkflowData = {
  name: "New Workflow",
  description: "A new workflow for automating tasks",
  isActive: false,
  steps: [],
};

// Custom node components
const AgentNode = ({ data, selected }: { data: any; selected: boolean }) => (
  <div className={`px-4 py-2 shadow-md rounded-md bg-white border-2 ${selected ? 'border-blue-500' : 'border-gray-200'} min-w-[150px]`}>
    <div className="flex items-center">
      <Bot className="h-4 w-4 text-blue-500 mr-2" />
      <div className="ml-2">
        <div className="text-sm font-bold">{data.name || 'Agent'}</div>
        <div className="text-xs text-gray-500">{data.agentName || 'Select Agent'}</div>
      </div>
    </div>
    {data.status && (
      <Badge variant={data.status === 'completed' ? 'default' : data.status === 'running' ? 'secondary' : 'destructive'} className="mt-1 text-xs">
        {data.status}
      </Badge>
    )}
  </div>
);

const ToolNode = ({ data, selected }: { data: any; selected: boolean }) => (
  <div className={`px-4 py-2 shadow-md rounded-md bg-white border-2 ${selected ? 'border-green-500' : 'border-gray-200'} min-w-[150px]`}>
    <div className="flex items-center">
      <Wrench className="h-4 w-4 text-green-500 mr-2" />
      <div className="ml-2">
        <div className="text-sm font-bold">{data.name || 'Tool'}</div>
        <div className="text-xs text-gray-500">{data.toolName || 'Select Tool'}</div>
      </div>
    </div>
    {data.status && (
      <Badge variant={data.status === 'completed' ? 'default' : data.status === 'running' ? 'secondary' : 'destructive'} className="mt-1 text-xs">
        {data.status}
      </Badge>
    )}
  </div>
);

const ConditionNode = ({ data, selected }: { data: any; selected: boolean }) => (
  <div className={`px-4 py-2 shadow-md rounded-md bg-white border-2 ${selected ? 'border-yellow-500' : 'border-gray-200'} min-w-[150px]`}>
    <div className="flex items-center">
      <Filter className="h-4 w-4 text-yellow-500 mr-2" />
      <div className="ml-2">
        <div className="text-sm font-bold">{data.name || 'Condition'}</div>
        <div className="text-xs text-gray-500">If/Then Logic</div>
      </div>
    </div>
  </div>
);

const HumanApprovalNode = ({ data, selected }: { data: any; selected: boolean }) => (
  <div className={`px-4 py-2 shadow-md rounded-md bg-white border-2 ${selected ? 'border-purple-500' : 'border-gray-200'} min-w-[150px]`}>
    <div className="flex items-center">
      <UserCheck className="h-4 w-4 text-purple-500 mr-2" />
      <div className="ml-2">
        <div className="text-sm font-bold">{data.name || 'Approval'}</div>
        <div className="text-xs text-gray-500">Human Review</div>
      </div>
    </div>
    {data.status && (
      <Badge variant={data.status === 'approved' ? 'default' : data.status === 'pending' ? 'secondary' : 'destructive'} className="mt-1 text-xs">
        {data.status}
      </Badge>
    )}
  </div>
);

const StartNode = ({ data, selected }: { data: any; selected: boolean }) => (
  <div className={`px-4 py-2 shadow-md rounded-full bg-green-100 border-2 ${selected ? 'border-green-500' : 'border-green-300'} min-w-[100px] text-center`}>
    <div className="flex items-center justify-center">
      <Play className="h-4 w-4 text-green-600 mr-1" />
      <div className="text-sm font-bold text-green-600">Start</div>
    </div>
  </div>
);

const EndNode = ({ data, selected }: { data: any; selected: boolean }) => (
  <div className={`px-4 py-2 shadow-md rounded-full bg-red-100 border-2 ${selected ? 'border-red-500' : 'border-red-300'} min-w-[100px] text-center`}>
    <div className="flex items-center justify-center">
      <CheckCircle className="h-4 w-4 text-red-600 mr-1" />
      <div className="text-sm font-bold text-red-600">End</div>
    </div>
  </div>
);

const nodeTypes: NodeTypes = {
  agent: AgentNode,
  tool: ToolNode,
  condition: ConditionNode,
  humanApproval: HumanApprovalNode,
  start: StartNode,
  end: EndNode,
};

const WorkflowBuilderContent: React.FC<WorkflowBuilderProps> = ({
  initialWorkflowData,
  workflowId,
  onSave,
  onTest,
  onDeploy,
}) => {
  const { send, onWorkflowEvent } = useWebSocket();
  const reactFlowInstance = useReactFlow();

  const [workflowData, setWorkflowData] = useState<WorkflowData>(initialWorkflowData || defaultWorkflowData);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDeploying, setIsDeploying] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState("design");
  const [agents, setAgents] = useState<any[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [currentExecution, setCurrentExecution] = useState<WorkflowExecution | null>(null);

  useEffect(() => {
    loadAgents();
    loadTools();
    if (workflowId) {
      loadWorkflow(workflowId);
      loadExecutions(workflowId);
    }
    setupWorkflowEventListeners();
  }, [workflowId]);

  const loadAgents = async () => {
    try {
      const response = await apiClient.getAgents();
      if (response.success) {
        setAgents(response.data.data);
      }
    } catch (error) {
      console.error('Failed to load agents:', error);
    }
  };

  const loadTools = async () => {
    try {
      const response = await apiClient.getTools();
      if (response.success) {
        setTools(response.data.data);
      }
    } catch (error) {
      console.error('Failed to load tools:', error);
    }
  };

  const loadWorkflow = async (id: string) => {
    try {
      setIsLoading(true);
      const response = await apiClient.getWorkflow(id);
      if (response.success) {
        setWorkflowData(response.data);
        convertStepsToNodesAndEdges(response.data.steps);
      }
    } catch (error) {
      console.error('Failed to load workflow:', error);
      toast({
        title: "Error",
        description: "Failed to load workflow data",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const loadExecutions = async (workflowId: string) => {
    try {
      const response = await apiClient.getWorkflow(workflowId);
      if (response.success && response.data.executions) {
        setExecutions(response.data.executions);
      }
    } catch (error) {
      console.error('Failed to load executions:', error);
    }
  };

  const setupWorkflowEventListeners = () => {
    // onWorkflowEvent is provided by the websocket hook; guard against undefined to avoid runtime TypeError
    if (typeof onWorkflowEvent === 'function') {
      onWorkflowEvent((message) => {
        switch (message.type) {
          case 'workflow_execution_started':
            if (message.data.workflowId === workflowId) {
              setCurrentExecution({
                id: message.data.executionId,
                status: 'RUNNING',
                startedAt: new Date(),
                stepResults: {},
              });
            }
            break;
          case 'workflow_step_completed':
            if (message.data.workflowId === workflowId) {
              updateNodeStatus(message.data.stepId, 'completed');
            }
            break;
          case 'workflow_execution_completed':
            if (message.data.workflowId === workflowId) {
              setCurrentExecution(prev => prev ? { ...prev, status: 'COMPLETED', completedAt: new Date() } : null);
              toast({
                title: "Workflow Completed",
                description: "The workflow has completed successfully",
              });
            }
            break;
          case 'workflow_execution_failed':
            if (message.data.workflowId === workflowId) {
              setCurrentExecution(prev => prev ? { ...prev, status: 'FAILED', error: message.data.error } : null);
              toast({
                title: "Workflow Failed",
                description: message.data.error || "The workflow execution failed",
                variant: "destructive",
              });
            }
            break;
        }
      });
    } else {
      // In some environments the websocket hook may not expose convenience helpers
      // Log for visibility but don't throw.
      console.warn('onWorkflowEvent not available from useWebSocket hook');
    }
  };

  const convertStepsToNodesAndEdges = (steps: WorkflowStep[]) => {
    const newNodes: Node[] = steps.map(step => ({
      id: step.id,
      type: step.type.toLowerCase(),
      position: step.position || { x: 0, y: 0 },
      data: {
        name: step.name,
        type: step.type,
        agentId: step.agentId,
        toolId: step.toolId,
        config: step.config,
        agentName: step.agentId ? agents.find(a => a.id === step.agentId)?.name : undefined,
        toolName: step.toolId ? tools.find(t => t.id === step.toolId)?.name : undefined,
      },
    }));

    const newEdges: Edge[] = [];
    steps.forEach(step => {
      if (step.nextSteps) {
        step.nextSteps.forEach(nextStepId => {
          newEdges.push({
            id: `${step.id}-${nextStepId}`,
            source: step.id,
            target: nextStepId,
            type: 'smoothstep',
            animated: true,
          });
        });
      }
    });

    setNodes(newNodes);
    setEdges(newEdges);
  };

  const updateNodeStatus = (nodeId: string, status: string) => {
    setNodes(nodes =>
      nodes.map(node =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, status } }
          : node
      )
    );
  };

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    setSelectedNode(node);
  }, []);

  const addNode = (type: string) => {
    const newNode: Node = {
      id: `${type}-${Date.now()}`,
      type: type.toLowerCase(),
      position: { x: Math.random() * 400, y: Math.random() * 400 },
      data: {
        name: `New ${type}`,
        type: type.toUpperCase(),
        config: {},
      },
    };

    setNodes(nodes => [...nodes, newNode]);
  };

  const deleteNode = (nodeId: string) => {
    setNodes(nodes => nodes.filter(node => node.id !== nodeId));
    setEdges(edges => edges.filter(edge => edge.source !== nodeId && edge.target !== nodeId));
    if (selectedNode?.id === nodeId) {
      setSelectedNode(null);
    }
  };

  const updateNodeData = (nodeId: string, data: any) => {
    setNodes(nodes =>
      nodes.map(node =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, ...data } }
          : node
      )
    );
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);

      const steps: WorkflowStep[] = nodes.map((node, index) => ({
        id: node.id,
        type: node.data.type,
        name: node.data.name,
        order: index,
        agentId: node.data.agentId,
        toolId: node.data.toolId,
        config: node.data.config || {},
        conditions: node.data.conditions,
        nextSteps: edges.filter(edge => edge.source === node.id).map(edge => edge.target),
        position: node.position,
      }));

      const workflowPayload = {
        ...workflowData,
        steps,
      };

      let response;
      if (workflowData.id) {
        response = await apiClient.updateWorkflow(workflowData.id, workflowPayload);
      } else {
        response = await apiClient.createWorkflow(workflowPayload);
      }

      if (response.success) {
        setWorkflowData(response.data);
        toast({
          title: "Workflow Saved",
          description: `Workflow "${workflowData.name}" has been saved successfully.`,
        });
        onSave?.(response.data);
      }
    } catch (error) {
      console.error('Save failed:', error);
      toast({
        title: "Save Failed",
        description: "Failed to save workflow. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (!workflowData.id) {
      toast({
        title: "Save Required",
        description: "Please save the workflow before testing.",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await apiClient.executeWorkflow(workflowData.id, {
        test: true,
        input: {},
      });

      if (response.success) {
        toast({
          title: "Test Started",
          description: "Workflow test execution has started.",
        });
        onTest?.(workflowData);
      }
    } catch (error) {
      console.error('Test failed:', error);
      toast({
        title: "Test Failed",
        description: "Failed to start workflow test.",
        variant: "destructive",
      });
    }
  };

  const handleDeploy = async () => {
    try {
      setIsDeploying(true);

      // First save the workflow if it's new
      if (!workflowData.id) {
        await handleSave();
      }

      // Update workflow to active status
      const response = await apiClient.updateWorkflow(workflowData.id!, { isActive: true });

      if (response.success) {
        setWorkflowData({ ...workflowData, isActive: true });

        // Send WebSocket event
        send("workflow.deploy", {
          workflowId: workflowData.id,
          workflowData,
        });

        toast({
          title: "Workflow Deployed",
          description: `Workflow "${workflowData.name}" is now active and ready to use.`,
        });

        onDeploy?.(workflowData);
      }
    } catch (error) {
      console.error('Deploy failed:', error);
      toast({
        title: "Deploy Failed",
        description: "Failed to deploy workflow. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeploying(false);
    }
  };

  if (isLoading && workflowId) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading workflow...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-background">
      <div className="flex justify-between items-center p-6 border-b glass-nav">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
            {workflowData.id ? 'Edit Workflow' : 'Create Workflow'}
          </h1>
          <p className="text-muted-foreground">
            {workflowData.id ? 'Modify your workflow configuration' : 'Design and configure a new automated workflow'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleSave}
            disabled={isSaving}
            className="hover-lift"
          >
            {isSaving ? (
              <>
                <div className="animate-spin mr-2 h-4 w-4 border-2 border-current border-t-transparent rounded-full"></div>
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={handleTest}
            disabled={!workflowData.id}
            className="hover-lift"
          >
            <Play className="mr-2 h-4 w-4" />
            Test
          </Button>
          <Button
            onClick={handleDeploy}
            disabled={isDeploying || !workflowData.name}
            className="hover-lift animate-pulse-glow"
          >
            {isDeploying ? (
              <>
                <div className="animate-spin mr-2 h-4 w-4 border-2 border-current border-t-transparent rounded-full"></div>
                Deploying...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Deploy
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-80 border-r p-4 overflow-auto custom-scrollbar">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3 glass">
              <TabsTrigger value="design" className="hover-lift">Design</TabsTrigger>
              <TabsTrigger value="config" className="hover-lift">Config</TabsTrigger>
              <TabsTrigger value="monitor" className="hover-lift">Monitor</TabsTrigger>
            </TabsList>

            <TabsContent value="design" className="space-y-4 mt-4 animate-fade-in">
              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center text-sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Components
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start hover-lift"
                    onClick={() => addNode('start')}
                  >
                    <Play className="mr-2 h-4 w-4 text-green-500" />
                    Start Node
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start hover-lift"
                    onClick={() => addNode('agent')}
                  >
                    <Bot className="mr-2 h-4 w-4 text-blue-500" />
                    AI Agent
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start hover-lift"
                    onClick={() => addNode('tool')}
                  >
                    <Wrench className="mr-2 h-4 w-4 text-green-500" />
                    Tool
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start hover-lift"
                    onClick={() => addNode('condition')}
                  >
                    <Filter className="mr-2 h-4 w-4 text-yellow-500" />
                    Condition
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start hover-lift"
                    onClick={() => addNode('humanApproval')}
                  >
                    <UserCheck className="mr-2 h-4 w-4 text-purple-500" />
                    Human Approval
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start hover-lift"
                    onClick={() => addNode('end')}
                  >
                    <CheckCircle className="mr-2 h-4 w-4 text-red-500" />
                    End Node
                  </Button>
                </CardContent>
              </Card>

              {selectedNode && (
                <Card className="glass-card hover-lift">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between text-sm">
                      <span className="flex items-center">
                        <Settings className="mr-2 h-4 w-4" />
                        Node Settings
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteNode(selectedNode.id)}
                        className="text-destructive hover:text-destructive hover-lift"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="node-name">Name</Label>
                      <Input
                        id="node-name"
                        value={selectedNode.data.name || ''}
                        onChange={(e) => updateNodeData(selectedNode.id, { name: e.target.value })}
                        className="focus-ring"
                      />
                    </div>

                    {selectedNode.data.type === 'AGENT' && (
                      <div className="space-y-2">
                        <Label htmlFor="agent-select">Select Agent</Label>
                        <Select
                          value={selectedNode.data.agentId || ''}
                          onValueChange={(value) => {
                            const agent = agents.find(a => a.id === value);
                            updateNodeData(selectedNode.id, {
                              agentId: value,
                              agentName: agent?.name
                            });
                          }}
                        >
                          <SelectTrigger className="focus-ring">
                            <SelectValue placeholder="Choose an agent" />
                          </SelectTrigger>
                          <SelectContent className="glass-card">
                            {agents.map((agent) => (
                              <SelectItem key={agent.id} value={agent.id}>
                                {agent.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {selectedNode.data.type === 'TOOL' && (
                      <div className="space-y-2">
                        <Label htmlFor="tool-select">Select Tool</Label>
                        <Select
                          value={selectedNode.data.toolId || ''}
                          onValueChange={(value) => {
                            const tool = tools.find(t => t.id === value);
                            updateNodeData(selectedNode.id, {
                              toolId: value,
                              toolName: tool?.name
                            });
                          }}
                        >
                          <SelectTrigger className="focus-ring">
                            <SelectValue placeholder="Choose a tool" />
                          </SelectTrigger>
                          <SelectContent className="glass-card">
                            {tools.map((tool) => (
                              <SelectItem key={tool.id} value={tool.id}>
                                {tool.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {selectedNode.data.type === 'CONDITION' && (
                      <div className="space-y-2">
                        <Label htmlFor="condition-config">Condition Logic</Label>
                        <Textarea
                          id="condition-config"
                          value={JSON.stringify(selectedNode.data.conditions || {}, null, 2)}
                          onChange={(e) => {
                            try {
                              const conditions = JSON.parse(e.target.value);
                              updateNodeData(selectedNode.id, { conditions });
                            } catch (error) {
                              // Invalid JSON, ignore
                            }
                          }}
                          rows={4}
                          className="font-mono focus-ring"
                          placeholder='{"type": "simple", "field": "result", "operator": "equals", "value": "success"}'
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="config" className="space-y-4 mt-4 animate-fade-in">
              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center text-sm">
                    <Workflow className="mr-2 h-4 w-4" />
                    Workflow Settings
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="workflow-name">Workflow Name</Label>
                    <Input
                      id="workflow-name"
                      value={workflowData.name}
                      onChange={(e) => setWorkflowData({ ...workflowData, name: e.target.value })}
                      className="focus-ring"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="workflow-description">Description</Label>
                    <Textarea
                      id="workflow-description"
                      value={workflowData.description}
                      onChange={(e) => setWorkflowData({ ...workflowData, description: e.target.value })}
                      rows={3}
                      className="focus-ring"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="workflow-active"
                      checked={workflowData.isActive}
                      onCheckedChange={(checked) => setWorkflowData({ ...workflowData, isActive: checked })}
                    />
                    <Label htmlFor="workflow-active">
                      {workflowData.isActive ? "Active" : "Inactive"}
                    </Label>
                    {workflowData.isActive && (
                      <Badge variant="secondary" className="animate-pulse-glow">
                        <Sparkles className="mr-1 h-3 w-3" />
                        Live
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="monitor" className="space-y-4 mt-4 animate-fade-in">
              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center text-sm">
                    <Eye className="mr-2 h-4 w-4" />
                    Execution Monitor
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {currentExecution ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Current Execution</span>
                        <Badge variant={
                          currentExecution.status === 'COMPLETED' ? 'default' :
                            currentExecution.status === 'RUNNING' ? 'secondary' :
                              currentExecution.status === 'FAILED' ? 'destructive' : 'outline'
                        }>
                          {currentExecution.status}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Started: {currentExecution.startedAt.toLocaleString()}
                      </div>
                      {currentExecution.error && (
                        <div className="text-xs text-destructive">
                          Error: {currentExecution.error}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground text-center py-4">
                      No active execution
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center text-sm">
                    <Clock className="mr-2 h-4 w-4" />
                    Recent Executions
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-48">
                    {executions.length > 0 ? (
                      <div className="space-y-2">
                        {executions.map((execution) => (
                          <div key={execution.id} className="flex items-center justify-between p-2 border rounded hover-lift">
                            <div>
                              <div className="text-xs font-medium">{execution.id.substring(0, 8)}...</div>
                              <div className="text-xs text-muted-foreground">
                                {execution.startedAt.toLocaleString()}
                              </div>
                            </div>
                            <Badge variant={
                              execution.status === 'COMPLETED' ? 'default' :
                                execution.status === 'RUNNING' ? 'secondary' :
                                  execution.status === 'FAILED' ? 'destructive' : 'outline'
                            }>
                              {execution.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground text-center py-4">
                        No executions yet
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="flex-1 relative">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            className="bg-gray-50"
          >
            <Controls className="glass" />
            <MiniMap className="glass" />
            <Background variant="dots" gap={12} size={1} />
            <Panel position="top-right" className="glass p-2 rounded-md">
              <div className="flex items-center space-x-2 text-sm">
                <div className="flex items-center">
                  <div className="w-2 h-2 bg-green-500 rounded-full mr-1"></div>
                  <span>Connected</span>
                </div>
                <Separator orientation="vertical" className="h-4" />
                <div className="flex items-center">
                  <GitBranch className="h-3 w-3 mr-1" />
                  <span>{nodes.length} nodes</span>
                </div>
              </div>
            </Panel>
          </ReactFlow>
        </div>
      </div>
    </div>
  );
};

const WorkflowBuilder: React.FC<WorkflowBuilderProps> = (props) => {
  return (
    <ReactFlowProvider>
      <WorkflowBuilderContent {...props} />
    </ReactFlowProvider>
  );
};

export default WorkflowBuilder;