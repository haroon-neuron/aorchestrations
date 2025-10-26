"use client";

import React, { useState, useEffect } from "react";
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
import { AlertCircle, Check, ChevronRight, Code, Copy, Play, Plus, Save, Settings, Sparkles, Trash2, Wand2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/components/ui/use-toast";
import { useWebSocket } from "@/lib/websocket";
import { apiClient } from "@/lib/api";

interface AgentBuilderProps {
  initialAgentData?: AgentData;
  agentId?: string;
  onSave?: (agentData: AgentData) => void;
  onTest?: (agentData: AgentData) => void;
  onDeploy?: (agentData: AgentData) => void;
}

interface AgentData {
  id?: string;
  name: string;
  description: string;
  provider: string;
  model: string;
  prompt: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  isActive: boolean;
  settings?: any;
}

interface Parameter {
  name: string;
  type: string;
  description: string;
  required: boolean;
  defaultValue?: string;
}

const defaultAgentData: AgentData = {
  name: "New Agent",
  description: "A helpful AI assistant",
  provider: "openai",
  model: "gpt-4o",
  prompt: "You are a helpful assistant. Answer the following question: {{question}}",
  systemPrompt: "You are a helpful AI assistant that provides accurate and concise information.",
  temperature: 0.7,
  maxTokens: 1000,
  isActive: true,
};

const AgentBuilder: React.FC<AgentBuilderProps> = ({
  initialAgentData,
  agentId,
  onSave,
  onTest,
  onDeploy,
}) => {
  const { send } = useWebSocket();
  const [agentData, setAgentData] = useState<AgentData>(initialAgentData || defaultAgentData);
  const [activeTab, setActiveTab] = useState("config");
  const [testInput, setTestInput] = useState<Record<string, string>>({
    question: "What is artificial intelligence?",
  });
  const [testResponse, setTestResponse] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDeploying, setIsDeploying] = useState<boolean>(false);
  const [providers, setProviders] = useState<any[]>([]);
  const [parameters, setParameters] = useState<Parameter[]>([
    {
      name: "question",
      type: "string",
      description: "The question to answer",
      required: true,
    },
  ]);

  useEffect(() => {
    loadProviders();
    if (agentId) {
      loadAgent(agentId);
    }
  }, [agentId]);

  const loadProviders = async () => {
    try {
      const response = await apiClient.getProviders();
      if (response.success) {
        setProviders(response.data);
      }
    } catch (error) {
      console.error('Failed to load providers:', error);
      toast({
        title: "Error",
        description: "Failed to load AI providers",
        variant: "destructive",
      });
    }
  };

  const loadAgent = async (id: string) => {
    try {
      setIsLoading(true);
      const response = await apiClient.getAgent(id);
      if (response.success) {
        setAgentData(response.data);
        // Extract parameters from prompt template
        const paramMatches = response.data.prompt.match(/\{\{([^}]+)\}\}/g);
        if (paramMatches) {
          const extractedParams = paramMatches.map((match: string) => {
            const name = match.replace(/[{}]/g, '').trim();
            return {
              name,
              type: "string",
              description: `Parameter: ${name}`,
              required: true,
            };
          });
          setParameters(extractedParams);
        }
      }
    } catch (error) {
      console.error('Failed to load agent:', error);
      toast({
        title: "Error",
        description: "Failed to load agent data",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: keyof AgentData, value: any) => {
    setAgentData({ ...agentData, [field]: value });
  };

  const handleParameterChange = (index: number, field: keyof Parameter, value: any) => {
    const updatedParameters = [...parameters];
    updatedParameters[index] = { ...updatedParameters[index], [field]: value };
    setParameters(updatedParameters);
  };

  const addParameter = () => {
    setParameters([
      ...parameters,
      { name: "", type: "string", description: "", required: false },
    ]);
  };

  const removeParameter = (index: number) => {
    const updatedParameters = [...parameters];
    updatedParameters.splice(index, 1);
    setParameters(updatedParameters);
  };

  const handleTestInputChange = (paramName: string, value: string) => {
    setTestInput({ ...testInput, [paramName]: value });
  };

  const handleTest = async () => {
    try {
      setIsLoading(true);
      setTestResponse("");

      if (agentData.id) {
        const response = await apiClient.testAgent(agentData.id, testInput);
        if (response.success) {
          setTestResponse(response.data.response);
          toast({
            title: "Test Successful",
            description: "Agent responded successfully",
          });
        }
      } else {
        // For new agents, simulate the test
        const simulatedResponse = await simulateAgentResponse(agentData, testInput);
        setTestResponse(simulatedResponse);
      }

      onTest?.(agentData);
    } catch (error) {
      console.error('Test failed:', error);
      toast({
        title: "Test Failed",
        description: "Failed to test agent. Please check your configuration.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const simulateAgentResponse = async (agent: AgentData, input: Record<string, string>): Promise<string> => {
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Replace template variables with actual input
    let processedPrompt = agent.prompt;
    Object.entries(input).forEach(([key, value]) => {
      processedPrompt = processedPrompt.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g'), value);
    });

    // Return a simulated response based on the question
    if (input.question?.toLowerCase().includes('artificial intelligence')) {
      return "Artificial Intelligence (AI) refers to computer systems designed to perform tasks that typically require human intelligence. These tasks include learning, reasoning, problem-solving, perception, and language understanding. AI can be categorized into narrow AI (designed for specific tasks) and general AI (with broader human-like capabilities). Modern AI applications include virtual assistants, recommendation systems, autonomous vehicles, and advanced data analysis tools.";
    } else {
      return `Based on your question "${input.question}", I can provide relevant information and assistance. This is a simulated response from the ${agent.name} agent using the ${agent.model} model.`;
    }
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);

      const agentPayload = {
        ...agentData,
        settings: {
          parameters,
          ...agentData.settings,
        },
      };

      let response;
      if (agentData.id) {
        response = await apiClient.updateAgent(agentData.id, agentPayload);
      } else {
        response = await apiClient.createAgent(agentPayload);
      }

      if (response.success) {
        setAgentData(response.data);
        toast({
          title: "Agent Saved",
          description: `Agent "${agentData.name}" has been saved successfully.`,
        });
        onSave?.(response.data);
      }
    } catch (error) {
      console.error('Save failed:', error);
      toast({
        title: "Save Failed",
        description: "Failed to save agent. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeploy = async () => {
    try {
      setIsDeploying(true);

      // First save the agent if it's new
      if (!agentData.id) {
        await handleSave();
      }

      // Update agent to active status
      const response = await apiClient.updateAgent(agentData.id!, { isActive: true });

      if (response.success) {
        setAgentData({ ...agentData, isActive: true });

        // Send WebSocket event
        send("agent.deploy", {
          agentId: agentData.id,
          agentData,
        });

        toast({
          title: "Agent Deployed",
          description: `Agent "${agentData.name}" is now active and ready to use.`,
        });

        onDeploy?.(agentData);
      }
    } catch (error) {
      console.error('Deploy failed:', error);
      toast({
        title: "Deploy Failed",
        description: "Failed to deploy agent. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeploying(false);
    }
  };

  const getModelOptions = (provider: string) => {
    const providerData = providers.find(p => p.id === provider);
    return providerData?.models || [];
  };

  if (isLoading && agentId) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading agent...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-background">
      <div className="flex justify-between items-center p-6 border-b glass-nav">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
            {agentData.id ? 'Edit Agent' : 'Create Agent'}
          </h1>
          <p className="text-muted-foreground">
            {agentData.id ? 'Modify your AI agent configuration' : 'Create and configure a new AI agent with reusable prompt templates'}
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
            disabled={isLoading}
            className="hover-lift"
          >
            <Play className="mr-2 h-4 w-4" />
            Test
          </Button>
          <Button
            onClick={handleDeploy}
            disabled={isDeploying || !agentData.name}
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
        <div className="w-2/3 p-4 overflow-auto custom-scrollbar">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3 glass">
              <TabsTrigger value="config" className="hover-lift">Configuration</TabsTrigger>
              <TabsTrigger value="prompt" className="hover-lift">Prompt Template</TabsTrigger>
              <TabsTrigger value="params" className="hover-lift">Parameters</TabsTrigger>
            </TabsList>

            <TabsContent value="config" className="space-y-4 mt-4 animate-fade-in">
              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Settings className="mr-2 h-5 w-5" />
                    Basic Configuration
                  </CardTitle>
                  <CardDescription>
                    Configure the basic settings for your agent
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Agent Name *</Label>
                      <Input
                        id="name"
                        value={agentData.name}
                        onChange={(e) => handleInputChange("name", e.target.value)}
                        placeholder="Enter agent name"
                        className="focus-ring"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="provider">Provider *</Label>
                      <Select
                        value={agentData.provider}
                        onValueChange={(value) => handleInputChange("provider", value)}
                      >
                        <SelectTrigger className="focus-ring">
                          <SelectValue placeholder="Select provider" />
                        </SelectTrigger>
                        <SelectContent className="glass-card">
                          {providers.map((provider) => (
                            <SelectItem key={provider.id} value={provider.id}>
                              {provider.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={agentData.description}
                      onChange={(e) => handleInputChange("description", e.target.value)}
                      rows={2}
                      placeholder="Describe what this agent does"
                      className="focus-ring"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="model">Model *</Label>
                      <Select
                        value={agentData.model}
                        onValueChange={(value) => handleInputChange("model", value)}
                      >
                        <SelectTrigger className="focus-ring">
                          <SelectValue placeholder="Select model" />
                        </SelectTrigger>
                        <SelectContent className="glass-card">
                          {getModelOptions(agentData.provider).map((model: any) => (
                            <SelectItem key={model.id} value={model.id}>
                              {model.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="status">Status</Label>
                      <div className="flex items-center space-x-2 pt-2">
                        <Switch
                          id="status"
                          checked={agentData.isActive}
                          onCheckedChange={(checked) => handleInputChange("isActive", checked)}
                        />
                        <Label htmlFor="status">
                          {agentData.isActive ? "Active" : "Inactive"}
                        </Label>
                        {agentData.isActive && (
                          <Badge variant="secondary" className="animate-pulse-glow">
                            <Sparkles className="mr-1 h-3 w-3" />
                            Live
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Wand2 className="mr-2 h-5 w-5" />
                    Advanced Settings
                  </CardTitle>
                  <CardDescription>
                    Fine-tune your agent's behavior and performance
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="temperature">
                        Temperature: {agentData.temperature}
                      </Label>
                      <Input
                        id="temperature"
                        type="range"
                        min="0"
                        max="2"
                        step="0.1"
                        value={agentData.temperature}
                        onChange={(e) => handleInputChange("temperature", parseFloat(e.target.value))}
                        className="focus-ring"
                      />
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Precise</span>
                        <span>Balanced</span>
                        <span>Creative</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="maxTokens">
                        Max Tokens: {agentData.maxTokens}
                      </Label>
                      <Input
                        id="maxTokens"
                        type="range"
                        min="100"
                        max="4000"
                        step="100"
                        value={agentData.maxTokens}
                        onChange={(e) => handleInputChange("maxTokens", parseInt(e.target.value))}
                        className="focus-ring"
                      />
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Short</span>
                        <span>Medium</span>
                        <span>Long</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="prompt" className="space-y-4 mt-4 animate-fade-in">
              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Code className="mr-2 h-5 w-5" />
                    System Prompt
                  </CardTitle>
                  <CardDescription>
                    Define the agent's personality, behavior, and role
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Textarea
                    value={agentData.systemPrompt}
                    onChange={(e) => handleInputChange("systemPrompt", e.target.value)}
                    rows={5}
                    className="font-mono focus-ring"
                    placeholder="You are a helpful AI assistant..."
                  />
                </CardContent>
              </Card>

              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Sparkles className="mr-2 h-5 w-5" />
                    Prompt Template
                  </CardTitle>
                  <CardDescription>
                    {"Design your prompt with parameter placeholders like {{ parameter_name }}"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Textarea
                    value={agentData.prompt}
                    onChange={(e) => handleInputChange("prompt", e.target.value)}
                    rows={8}
                    className="font-mono focus-ring"
                    placeholder="You are a helpful assistant. Answer the following question: {{question}}"
                  />

                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="text-sm font-medium">Available Parameters:</h4>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {parameters.map((param, index) => (
                          <Badge key={index} variant="outline" className="hover-lift">
                            {param.name || 'unnamed'}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveTab("params")}
                      className="hover-lift"
                    >
                      <Settings className="mr-2 h-4 w-4" />
                      Manage Parameters
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="params" className="space-y-4 mt-4 animate-fade-in">
              <Card className="glass-card hover-lift">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Settings className="mr-2 h-5 w-5" />
                    Parameter Configuration
                  </CardTitle>
                  <CardDescription>
                    Define the parameters your agent needs for dynamic prompts
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {parameters.map((param, index) => (
                      <div
                        key={index}
                        className="grid grid-cols-12 gap-4 items-start border p-4 rounded-md glass hover-lift"
                      >
                        <div className="col-span-3 space-y-2">
                          <Label htmlFor={`param-name-${index}`}>Name *</Label>
                          <Input
                            id={`param-name-${index}`}
                            value={param.name}
                            onChange={(e) => handleParameterChange(index, "name", e.target.value)}
                            placeholder="parameter_name"
                            className="focus-ring"
                          />
                        </div>
                        <div className="col-span-2 space-y-2">
                          <Label htmlFor={`param-type-${index}`}>Type</Label>
                          <Select
                            value={param.type}
                            onValueChange={(value) => handleParameterChange(index, "type", value)}
                          >
                            <SelectTrigger id={`param-type-${index}`} className="focus-ring">
                              <SelectValue placeholder="Type" />
                            </SelectTrigger>
                            <SelectContent className="glass-card">
                              <SelectItem value="string">String</SelectItem>
                              <SelectItem value="number">Number</SelectItem>
                              <SelectItem value="boolean">Boolean</SelectItem>
                              <SelectItem value="array">Array</SelectItem>
                              <SelectItem value="object">Object</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-5 space-y-2">
                          <Label htmlFor={`param-desc-${index}`}>Description</Label>
                          <Input
                            id={`param-desc-${index}`}
                            value={param.description}
                            onChange={(e) => handleParameterChange(index, "description", e.target.value)}
                            placeholder="Parameter description"
                            className="focus-ring"
                          />
                        </div>
                        <div className="col-span-1 space-y-2">
                          <Label htmlFor={`param-req-${index}`}>Required</Label>
                          <div className="pt-2">
                            <Switch
                              id={`param-req-${index}`}
                              checked={param.required}
                              onCheckedChange={(checked) => handleParameterChange(index, "required", checked)}
                            />
                          </div>
                        </div>
                        <div className="col-span-1 pt-8">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeParameter(index)}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 hover-lift"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}

                    <Button variant="outline" onClick={addParameter} className="hover-lift">
                      <Plus className="mr-2 h-4 w-4" />
                      Add Parameter
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Alert className="glass">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Parameter Tips</AlertTitle>
                <AlertDescription>
                  {"Parameters should be referenced in your prompt template using double curly braces: {{ parameter_name }}"}
                </AlertDescription>
              </Alert>
            </TabsContent>
          </Tabs>
        </div>

        <div className="w-1/3 border-l p-4 overflow-auto custom-scrollbar">
          <Card className="h-full flex flex-col glass-card">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Play className="mr-2 h-5 w-5" />
                Test Agent
              </CardTitle>
              <CardDescription>
                Try your agent with sample inputs to see how it responds
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-1 overflow-auto space-y-4">
              <div className="space-y-4">
                {parameters.map((param, index) => (
                  <div key={index} className="space-y-2">
                    <Label htmlFor={`test-param-${param.name}`} className="flex items-center">
                      {param.name}
                      {param.required && <span className="text-destructive ml-1">*</span>}
                    </Label>
                    <Input
                      id={`test-param-${param.name}`}
                      value={testInput[param.name] || ""}
                      onChange={(e) => handleTestInputChange(param.name, e.target.value)}
                      placeholder={param.description}
                      className="focus-ring"
                    />
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label>Response</Label>
                  {testResponse && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigator.clipboard.writeText(testResponse)}
                      className="hover-lift"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Copy
                    </Button>
                  )}
                </div>
                <div className="min-h-[200px] max-h-[400px] overflow-auto border rounded-md p-4 bg-muted/30 custom-scrollbar">
                  {isLoading ? (
                    <div className="flex items-center justify-center h-full">
                      <div className="text-center">
                        <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                        <div className="animate-pulse text-muted-foreground">
                          Generating response...
                        </div>
                      </div>
                    </div>
                  ) : testResponse ? (
                    <div className="whitespace-pre-wrap text-sm">{testResponse}</div>
                  ) : (
                    <div className="text-muted-foreground text-center h-full flex items-center justify-center">
                      <div className="text-center">
                        <Play className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>Click "Test Agent" to see the response</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
            <div className="border-t p-4">
              <div className="w-full flex justify-between items-center">
                <div className="flex items-center">
                  <Avatar className="h-8 w-8 mr-2 hover-lift">
                    <AvatarImage
                      src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${agentData.name}`}
                    />
                    <AvatarFallback>
                      {agentData.name.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium">{agentData.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {agentData.model} • {agentData.provider}
                    </p>
                  </div>
                </div>
                <Button
                  onClick={handleTest}
                  disabled={isLoading || !agentData.name}
                  className="hover-lift"
                >
                  {isLoading ? (
                    <div className="flex items-center">
                      <div className="animate-spin mr-2 h-4 w-4 border-2 border-current border-t-transparent rounded-full"></div>
                      Testing...
                    </div>
                  ) : (
                    <>
                      <Play className="mr-2 h-4 w-4" />
                      Test Agent
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AgentBuilder;