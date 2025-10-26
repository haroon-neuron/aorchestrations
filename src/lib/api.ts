import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { toast } from '@/components/ui/use-toast';

interface ApiResponse<T = any> {
  data: T;
  message?: string;
  success: boolean;
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

class ApiClient {
  private client: AxiosInstance;
  private token: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api',
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
    this.loadToken();
  }

  private setupInterceptors() {
    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        if (this.token) {
          config.headers.Authorization = `Bearer ${this.token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          this.clearToken();
          window.location.href = '/auth/login';
        } else if (error.response?.status >= 500) {
          toast({
            title: 'Server Error',
            description: 'Something went wrong. Please try again later.',
            variant: 'destructive',
          });
        }
        return Promise.reject(error);
      }
    );
  }

  private loadToken() {
    if (typeof window !== 'undefined') {
      this.token = localStorage.getItem('auth_token');
    }
  }

  setToken(token: string) {
    this.token = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem('auth_token', token);
    }
  }

  clearToken() {
    this.token = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
    }
  }

  // Auth endpoints
  async login(email: string, password: string): Promise<ApiResponse<{ token: string; user: any }>> {
    const response = await this.client.post('/auth/login', { email, password });
    return response.data;
  }

  async register(userData: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    organizationName?: string;
  }): Promise<ApiResponse<{ token: string; user: any }>> {
    const response = await this.client.post('/auth/register', userData);
    return response.data;
  }

  async logout(): Promise<void> {
    await this.client.post('/auth/logout');
    this.clearToken();
  }

  // Agent endpoints
  async getAgents(params?: {
    page?: number;
    limit?: number;
    search?: string;
    organizationId?: string;
  }): Promise<ApiResponse<PaginatedResponse<any>>> {
    const response = await this.client.get('/agents', { params });
    return response.data;
  }

  async getAgent(id: string): Promise<ApiResponse<any>> {
    const response = await this.client.get(`/agents/${id}`);
    return response.data;
  }

  async createAgent(agentData: {
    name: string;
    description: string;
    prompt: string;
    model: string;
    provider: string;
    temperature: number;
    maxTokens: number;
    systemPrompt?: string;
    settings?: any;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/agents', agentData);
    return response.data;
  }

  async updateAgent(id: string, agentData: Partial<any>): Promise<ApiResponse<any>> {
    const response = await this.client.patch(`/agents/${id}`, agentData);
    return response.data;
  }

  async deleteAgent(id: string): Promise<ApiResponse<void>> {
    const response = await this.client.delete(`/agents/${id}`);
    return response.data;
  }

  async testAgent(id: string, input: any): Promise<ApiResponse<{ response: string; usage: any }>> {
    const response = await this.client.post(`/agents/${id}/test`, { input });
    return response.data;
  }

  // Tool endpoints
  async getTools(params?: {
    page?: number;
    limit?: number;
    search?: string;
    type?: string;
  }): Promise<ApiResponse<PaginatedResponse<any>>> {
    const response = await this.client.get('/tools', { params });
    return response.data;
  }

  async getTool(id: string): Promise<ApiResponse<any>> {
    const response = await this.client.get(`/tools/${id}`);
    return response.data;
  }

  async createTool(toolData: {
    name: string;
    description: string;
    type: string;
    endpoint?: string;
    method?: string;
    headers?: any;
    authentication?: any;
    inputSchema: any;
    outputSchema?: any;
    timeout?: number;
    retryCount?: number;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/tools', toolData);
    return response.data;
  }

  async updateTool(id: string, toolData: Partial<any>): Promise<ApiResponse<any>> {
    const response = await this.client.patch(`/tools/${id}`, toolData);
    return response.data;
  }

  async deleteTool(id: string): Promise<ApiResponse<void>> {
    const response = await this.client.delete(`/tools/${id}`);
    return response.data;
  }

  async testTool(id: string, input: any): Promise<ApiResponse<any>> {
    const response = await this.client.post(`/tools/${id}/test`, { input });
    return response.data;
  }

  // Workflow endpoints
  async getWorkflows(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<ApiResponse<PaginatedResponse<any>>> {
    const response = await this.client.get('/workflows', { params });
    return response.data;
  }

  async getWorkflow(id: string): Promise<ApiResponse<any>> {
    const response = await this.client.get(`/workflows/${id}`);
    return response.data;
  }

  async createWorkflow(workflowData: {
    name: string;
    description: string;
    steps: any[];
    settings?: any;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/workflows', workflowData);
    return response.data;
  }

  async updateWorkflow(id: string, workflowData: Partial<any>): Promise<ApiResponse<any>> {
    const response = await this.client.patch(`/workflows/${id}`, workflowData);
    return response.data;
  }

  async deleteWorkflow(id: string): Promise<ApiResponse<void>> {
    const response = await this.client.delete(`/workflows/${id}`);
    return response.data;
  }

  async executeWorkflow(id: string, input?: any): Promise<ApiResponse<{ executionId: string }>> {
    const response = await this.client.post(`/workflows/${id}/execute`, { input });
    return response.data;
  }

  async getWorkflowExecution(workflowId: string, executionId: string): Promise<ApiResponse<any>> {
    const response = await this.client.get(`/workflows/${workflowId}/executions/${executionId}`);
    return response.data;
  }

  // Session endpoints
  async createSession(sessionData: {
    agentId?: string;
    context?: any;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.post('/sessions', sessionData);
    return response.data;
  }

  async getSession(id: string): Promise<ApiResponse<any>> {
    const response = await this.client.get(`/sessions/${id}`);
    return response.data;
  }

  async updateSession(id: string, sessionData: {
    context?: any;
    memory?: any;
  }): Promise<ApiResponse<any>> {
    const response = await this.client.patch(`/sessions/${id}`, sessionData);
    return response.data;
  }

  // Analytics endpoints
  async getAnalytics(params: {
    startDate: string;
    endDate: string;
    type?: 'agents' | 'tools' | 'workflows';
  }): Promise<ApiResponse<any>> {
    const response = await this.client.get('/analytics', { params });
    return response.data;
  }

  async getUsageStats(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/analytics/usage');
    return response.data;
  }

  // Organization endpoints
  async getOrganization(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/organizations/current');
    return response.data;
  }

  async updateOrganization(orgData: Partial<any>): Promise<ApiResponse<any>> {
    const response = await this.client.patch('/organizations/current', orgData);
    return response.data;
  }

  async getTeamMembers(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/organizations/members');
    return response.data;
  }

  async inviteTeamMember(email: string, role: string): Promise<ApiResponse<any>> {
    const response = await this.client.post('/organizations/invite', { email, role });
    return response.data;
  }

  async removeTeamMember(userId: string): Promise<ApiResponse<void>> {
    const response = await this.client.delete(`/organizations/members/${userId}`);
    return response.data;
  }

  // Provider endpoints
  async getProviders(): Promise<ApiResponse<any[]>> {
    const response = await this.client.get('/providers');
    return response.data;
  }

  async testProvider(provider: string, config: any): Promise<ApiResponse<any>> {
    const response = await this.client.post('/providers/test', { provider, config });
    return response.data;
  }
}

export const apiClient = new ApiClient();
export default apiClient;