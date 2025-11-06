import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { MetricsSummary } from "@/lib/api";
import { TimeSeriesChart, PieChart, BarChart } from "@/components/Charts";
import { 
  Activity, 
  Clock, 
  TrendingUp, 
  Users, 
  AlertCircle, 
  DollarSign, 
  ArrowUpDown, 
  Home,
  Zap,
  Download,
  Upload,
  Gauge,
  Server,
  Database,
  LineChart
} from "lucide-react";

export function MetricsDashboard() {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState<MetricsSummary>({
    rps: 0,
    rpm: 0,
    tps: 0,
    inputTps: 0,
    outputTps: 0,
    tpsRatioIo: 0,
    activeSessions: 0,
    errorRate: 0,
    avgLatencyMs: 0,
    totalRequests: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCostUsd: null,
    modelStats: {},
    activeConnections: [],
    successRate: 100,
    totalErrors: 0,
    peakRps: 0,
    peakTps: 0,
  });
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Historical data for charts
  const [rpsHistory, setRpsHistory] = useState<{ timestamps: number[]; values: number[] }>({ timestamps: [], values: [] });
  const [tpsHistory, setTpsHistory] = useState<{ timestamps: number[]; values: number[] }>({ timestamps: [], values: [] });
  const [latencyHistory, setLatencyHistory] = useState<{ timestamps: number[]; values: number[] }>({ timestamps: [], values: [] });
  const [showCharts, setShowCharts] = useState(true);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    let pollInterval: NodeJS.Timeout | null = null;

    const connectSSE = () => {
      try {
        const sseUrl = api.getMetricsSSEUrl();
        eventSource = new EventSource(sseUrl);

        eventSource.onopen = () => {
          setIsConnected(true);
          setError(null);
        };

        eventSource.addEventListener("summary", (event) => {
          try {
            const data = JSON.parse(event.data) as MetricsSummary;
            setMetrics(data);
            
            // Update chart histories
            const now = Date.now();
            const maxHistoryPoints = 60; // Keep last 60 data points
            
            setRpsHistory(prev => {
              const newTimestamps = [...prev.timestamps, now];
              const newValues = [...prev.values, data.rps];
              if (newTimestamps.length > maxHistoryPoints) {
                newTimestamps.shift();
                newValues.shift();
              }
              return { timestamps: newTimestamps, values: newValues };
            });
            
            setTpsHistory(prev => {
              const newTimestamps = [...prev.timestamps, now];
              const newValues = [...prev.values, data.tps];
              if (newTimestamps.length > maxHistoryPoints) {
                newTimestamps.shift();
                newValues.shift();
              }
              return { timestamps: newTimestamps, values: newValues };
            });
            
            setLatencyHistory(prev => {
              const newTimestamps = [...prev.timestamps, now];
              const newValues = [...prev.values, data.avgLatencyMs];
              if (newTimestamps.length > maxHistoryPoints) {
                newTimestamps.shift();
                newValues.shift();
              }
              return { timestamps: newTimestamps, values: newValues };
            });
          } catch (err) {
            console.error("Failed to parse metrics:", err);
          }
        });

        eventSource.onerror = () => {
          setIsConnected(false);
          eventSource?.close();
          // Fallback to polling
          startPolling();
        };
      } catch (err) {
        console.error("Failed to connect to SSE:", err);
        setError("Failed to connect to metrics stream");
        // Fallback to polling
        startPolling();
      }
    };

    const startPolling = () => {
      if (pollInterval) return;
      
      const poll = async () => {
        try {
          const data = await api.getMetricsSummary();
          setMetrics(data);
          setIsConnected(true);
          setError(null);
        } catch (err) {
          console.error("Failed to fetch metrics:", err);
          setError("Failed to fetch metrics");
          setIsConnected(false);
        }
      };

      poll(); // Initial fetch
      pollInterval = setInterval(poll, 2000);
    };

    // Try SSE first
    connectSSE();

    return () => {
      if (eventSource) {
        eventSource.close();
      }
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, []);

  const formatNumber = (num: number): string => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(2) + "M";
    } else if (num >= 1000) {
      return (num / 1000).toFixed(2) + "K";
    }
    return num.toFixed(0);
  };

  const formatCurrency = (amount: number | null): string => {
    if (amount === null) return "N/A";
    return `$${amount.toFixed(4)}`;
  };

  return (
    <div className="h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 font-sans flex flex-col overflow-hidden relative">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse" style={{animationDelay: '1s'}}></div>
        <div className="absolute top-1/2 left-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl animate-pulse" style={{animationDelay: '2s'}}></div>
      </div>

      {/* Header */}
      <header className="relative z-10 flex h-20 items-center justify-between border-b border-white/10 bg-black/40 backdrop-blur-xl px-6 shadow-2xl">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => navigate('/dashboard')} 
            className="transition-all hover:scale-110 hover:bg-white/10 border border-white/20 backdrop-blur-sm group"
          >
            <Home className="h-5 w-5 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
          </Button>
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-cyan-500 to-blue-500 rounded-xl blur-lg opacity-75 animate-pulse"></div>
              <div className="relative p-3 bg-gradient-to-br from-cyan-500 via-blue-500 to-purple-600 rounded-xl shadow-lg">
                <Activity className="h-6 w-6 text-white" />
              </div>
            </div>
            <div>
              <h1 className="text-2xl font-black bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent tracking-tight">
                METRICS DASHBOARD
              </h1>
              <div className="flex items-center gap-2">
                <div className="h-1 w-1 rounded-full bg-cyan-400 animate-ping"></div>
                <p className="text-xs text-cyan-300/80 font-medium uppercase tracking-wider">Real-time Neural Monitoring</p>
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 px-4 py-2 bg-gradient-to-r from-black/60 to-black/40 rounded-full border border-white/20 shadow-lg backdrop-blur-sm">
            <div className="relative">
              <div
                className={`h-3 w-3 rounded-full ${
                  isConnected ? "bg-green-400" : "bg-red-400"
                } animate-pulse shadow-lg`}
              />
              <div
                className={`absolute inset-0 h-3 w-3 rounded-full ${
                  isConnected ? "bg-green-400" : "bg-red-400"
                } animate-ping opacity-75`}
              />
            </div>
            <span className="text-sm font-bold text-white uppercase tracking-wider">
              {isConnected ? "LIVE" : "OFFLINE"}
            </span>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-auto relative z-10">
        <div className="p-6 space-y-6 max-w-[1800px] mx-auto">

        {error && (
          <div className="relative overflow-hidden bg-gradient-to-r from-red-500/20 to-orange-500/20 border border-red-500/50 rounded-2xl p-4 flex items-center gap-3 shadow-2xl backdrop-blur-xl animate-in slide-in-from-top">
            <div className="absolute inset-0 bg-gradient-to-r from-red-600/10 to-orange-600/10 animate-pulse"></div>
            <div className="relative p-3 bg-gradient-to-br from-red-500 to-orange-500 rounded-xl shadow-lg">
              <AlertCircle className="h-6 w-6 text-white animate-pulse" />
            </div>
            <div className="relative">
              <p className="font-bold text-red-200 text-lg uppercase tracking-wide">System Alert</p>
              <p className="text-sm text-red-300/90 font-medium">{error}</p>
            </div>
          </div>
        )}

        {/* Hero Stats - Most Important Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <HeroMetricCard
            title="Requests/Min"
            value={metrics.rpm.toFixed(0)}
            subtitle="Average request rate"
            icon={<Zap className="h-8 w-8" />}
            gradient="from-blue-500 to-cyan-500"
            trend={metrics.rps > 0 ? "up" : "stable"}
          />
          <HeroMetricCard
            title="Active Sessions"
            value={metrics.activeSessions.toString()}
            subtitle="Current connections"
            icon={<Users className="h-8 w-8" />}
            gradient="from-purple-500 to-pink-500"
            trend="stable"
          />
          <HeroMetricCard
            title="Total Cost"
            value={formatCurrency(metrics.totalCostUsd)}
            subtitle="Estimated API cost"
            icon={<DollarSign className="h-8 w-8" />}
            gradient="from-emerald-500 to-green-500"
            trend="up"
          />
        </div>

        {/* Real-time Charts */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl blur-lg opacity-75 animate-pulse"></div>
                <div className="relative p-3 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-600 rounded-xl shadow-2xl">
                  <LineChart className="h-6 w-6 text-white" />
                </div>
              </div>
              <div>
                <h2 className="text-2xl font-black bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent uppercase tracking-tight">
                  Real-time Analytics
                </h2>
                <div className="h-1 w-20 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full mt-1"></div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCharts(!showCharts)}
              className="transition-all bg-black/40 border-white/20 text-cyan-400 hover:bg-white/10 hover:text-cyan-300 backdrop-blur-sm font-bold uppercase tracking-wider"
            >
              {showCharts ? '◀ Hide Charts' : 'Show Charts ▶'}
            </Button>
          </div>

          {showCharts && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
              <TimeSeriesChart
                data={rpsHistory}
                title="Requests Per Second"
                color="#3b82f6"
                unit="req/s"
                height={200}
              />
              <TimeSeriesChart
                data={tpsHistory}
                title="Tokens Per Second"
                color="#8b5cf6"
                unit="tok/s"
                height={200}
              />
              <TimeSeriesChart
                data={latencyHistory}
                title="Average Latency"
                color="#f59e0b"
                unit="ms"
                height={200}
              />
            </div>
          )}

          {showCharts && Object.keys(metrics.modelStats).length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              <PieChart
                data={Object.entries(metrics.modelStats).map(([model, stats]) => ({
                  label: model,
                  value: stats.requests,
                  color: `hsl(${Math.random() * 360}, 70%, 60%)`,
                }))}
                title="Requests by Model"
                height={250}
              />
              <BarChart
                data={Object.entries(metrics.modelStats).map(([model, stats]) => ({
                  label: model,
                  value: stats.totalTokens,
                  color: `hsl(${Math.random() * 360}, 70%, 60%)`,
                }))}
                title="Token Usage by Model"
                height={250}
              />
            </div>
          )}
        </div>

        {/* Real-time Performance */}
        <div>
          <div className="flex items-center gap-4 mb-6">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-xl blur-lg opacity-75 animate-pulse"></div>
              <div className="relative p-3 bg-gradient-to-br from-blue-500 to-cyan-600 rounded-xl shadow-2xl">
                <Gauge className="h-6 w-6 text-white" />
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-black bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent uppercase tracking-tight">
                Real-time Performance
              </h2>
              <div className="h-1 w-24 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full mt-1"></div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Requests/Second"
              value={metrics.rps.toFixed(2)}
              icon={<TrendingUp className="h-5 w-5" />}
              gradient="from-blue-500 to-blue-600"
              subtitle="Live RPS"
              animated
            />
            <MetricCard
              title="Tokens/Second"
              value={metrics.tps.toFixed(0)}
              icon={<Database className="h-5 w-5" />}
              gradient="from-purple-500 to-purple-600"
              subtitle="Processing rate"
              animated
            />
            <MetricCard
              title="Avg Latency"
              value={`${metrics.avgLatencyMs}ms`}
              icon={<Clock className="h-5 w-5" />}
              gradient="from-amber-500 to-orange-600"
              subtitle="Response time"
              animated
            />
            <MetricCard
              title="Error Rate"
              value={`${metrics.errorRate.toFixed(2)}%`}
              icon={<AlertCircle className="h-5 w-5" />}
              gradient={metrics.errorRate > 5 ? "from-red-500 to-red-600" : "from-green-500 to-green-600"}
              subtitle="Failed requests"
              animated
            />
          </div>
        </div>

        {/* Token Processing */}
        <div>
          <div className="flex items-center gap-2 mb-4">
            <div className="p-2 bg-gradient-to-br from-cyan-500 to-blue-500 rounded-lg">
              <Database className="h-4 w-4 text-white" />
            </div>
            <h2 className="text-lg font-bold text-gray-900">Token Processing</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Input TPS"
              value={metrics.inputTps.toFixed(0)}
              icon={<Download className="h-5 w-5" />}
              gradient="from-cyan-500 to-blue-600"
              subtitle="Input tokens/sec"
              animated
            />
            <MetricCard
              title="Output TPS"
              value={metrics.outputTps.toFixed(0)}
              icon={<Upload className="h-5 w-5" />}
              gradient="from-teal-500 to-green-600"
              subtitle="Output tokens/sec"
              animated
            />
            <MetricCard
              title="Input Tokens/Min"
              value={formatNumber(metrics.inputTps * 60)}
              icon={<Download className="h-5 w-5" />}
              gradient="from-indigo-500 to-purple-600"
              subtitle="Per minute rate"
            />
            <MetricCard
              title="Output Tokens/Min"
              value={formatNumber(metrics.outputTps * 60)}
              icon={<Upload className="h-5 w-5" />}
              gradient="from-violet-500 to-fuchsia-600"
              subtitle="Per minute rate"
            />
          </div>
        </div>

        {/* All-time Statistics */}
        <div>
          <div className="flex items-center gap-4 mb-6">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-slate-500 to-gray-600 rounded-xl blur-lg opacity-75 animate-pulse"></div>
              <div className="relative p-3 bg-gradient-to-br from-slate-600 to-gray-700 rounded-xl shadow-2xl">
                <Server className="h-6 w-6 text-white" />
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-black bg-gradient-to-r from-slate-300 to-gray-400 bg-clip-text text-transparent uppercase tracking-tight">
                All-time Statistics
              </h2>
              <div className="h-1 w-24 bg-gradient-to-r from-slate-500 to-gray-600 rounded-full mt-1"></div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Total Requests"
              value={formatNumber(metrics.totalRequests)}
              icon={<Activity className="h-5 w-5" />}
              gradient="from-slate-600 to-gray-700"
              subtitle="Lifetime requests"
            />
            <MetricCard
              title="Total Input Tokens"
              value={formatNumber(metrics.totalInputTokens)}
              icon={<Download className="h-5 w-5" />}
              gradient="from-blue-600 to-cyan-600"
              subtitle="Lifetime input"
            />
            <MetricCard
              title="Total Output Tokens"
              value={formatNumber(metrics.totalOutputTokens)}
              icon={<Upload className="h-5 w-5" />}
              gradient="from-green-600 to-teal-600"
              subtitle="Lifetime output"
            />
            <MetricCard
              title="Success Rate"
              value={`${metrics.successRate.toFixed(1)}%`}
              icon={<TrendingUp className="h-5 w-5" />}
              gradient="from-emerald-500 to-green-600"
              subtitle={`${metrics.totalErrors} errors`}
            />
          </div>
        </div>

        {/* Model Usage Statistics */}
        {Object.keys(metrics.modelStats).length > 0 && (
          <div>
            <div className="flex items-center gap-4 mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl blur-lg opacity-75 animate-pulse"></div>
                <div className="relative p-3 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-xl shadow-2xl">
                  <Database className="h-6 w-6 text-white" />
                </div>
              </div>
              <div>
                <h2 className="text-2xl font-black bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent uppercase tracking-tight">
                  Model Usage
                </h2>
                <div className="h-1 w-20 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-full mt-1"></div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4">
              {Object.entries(metrics.modelStats)
                .sort(([, a], [, b]) => b.requests - a.requests)
                .map(([modelName, stats]) => (
                  <ModelStatsCard
                    key={modelName}
                    modelName={modelName}
                    stats={stats}
                    formatNumber={formatNumber}
                    formatCurrency={formatCurrency}
                  />
                ))}
            </div>
          </div>
        )}

        {/* Active Connections */}
        {metrics.activeConnections.length > 0 && (
          <div>
            <div className="flex items-center gap-4 mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-pink-500 to-rose-500 rounded-xl blur-lg opacity-75 animate-pulse"></div>
                <div className="relative p-3 bg-gradient-to-br from-pink-500 to-rose-500 rounded-xl shadow-2xl">
                  <Users className="h-6 w-6 text-white" />
                </div>
              </div>
              <div>
                <h2 className="text-2xl font-black bg-gradient-to-r from-pink-400 to-rose-400 bg-clip-text text-transparent uppercase tracking-tight">
                  Active Connections
                </h2>
                <div className="h-1 w-28 bg-gradient-to-r from-pink-500 to-rose-500 rounded-full mt-1"></div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {metrics.activeConnections.map((conn) => (
                <ConnectionCard
                  key={conn.sessionId}
                  connection={conn}
                  formatNumber={formatNumber}
                />
              ))}
            </div>
          </div>
        )}

        {/* Peak Performance */}
        <div>
          <div className="flex items-center gap-4 mb-6">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-rose-500 to-orange-500 rounded-xl blur-lg opacity-75 animate-pulse"></div>
              <div className="relative p-3 bg-gradient-to-br from-rose-500 to-orange-500 rounded-xl shadow-2xl">
                <Zap className="h-6 w-6 text-white" />
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-black bg-gradient-to-r from-rose-400 to-orange-400 bg-clip-text text-transparent uppercase tracking-tight">
                Peak Performance
              </h2>
              <div className="h-1 w-24 bg-gradient-to-r from-rose-500 to-orange-500 rounded-full mt-1"></div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <MetricCard
              title="Peak RPS"
              value={metrics.peakRps.toFixed(2)}
              icon={<TrendingUp className="h-5 w-5" />}
              gradient="from-rose-500 to-red-600"
              subtitle="Highest requests/sec"
            />
            <MetricCard
              title="Peak TPS"
              value={formatNumber(metrics.peakTps)}
              icon={<Zap className="h-5 w-5" />}
              gradient="from-orange-500 to-amber-600"
              subtitle="Highest tokens/sec"
            />
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

interface HeroMetricCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  gradient: string;
  trend?: "up" | "down" | "stable";
}

function HeroMetricCard({ title, value, subtitle, icon, gradient, trend }: HeroMetricCardProps) {
  return (
    <div className="relative group">
      {/* Glow effect */}
      <div className={`absolute -inset-0.5 bg-gradient-to-r ${gradient} rounded-2xl blur opacity-30 group-hover:opacity-60 transition duration-500 animate-pulse`}></div>
      
      <Card className="relative overflow-hidden border border-white/10 bg-black/40 backdrop-blur-xl shadow-2xl hover:shadow-cyan-500/20 transition-all duration-500 transform hover:scale-[1.02]">
        <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-5`} />
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:20px_20px]"></div>
        
        <div className="relative p-6">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-xs font-bold text-cyan-400/80 mb-2 uppercase tracking-widest">{title}</p>
              <p className={`text-5xl font-black bg-gradient-to-br ${gradient} bg-clip-text text-transparent mb-2 drop-shadow-lg tracking-tight`}>
                {value}
              </p>
              <p className="text-xs text-gray-400 font-medium">{subtitle}</p>
            </div>
            <div className="relative">
              <div className={`absolute inset-0 bg-gradient-to-br ${gradient} rounded-2xl blur-md opacity-75 animate-pulse`}></div>
              <div className={`relative p-4 bg-gradient-to-br ${gradient} rounded-2xl shadow-2xl transform group-hover:rotate-12 transition-transform duration-500`}>
                <div className="text-white">{icon}</div>
              </div>
            </div>
          </div>
          {trend && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <div className="flex items-center gap-2 text-xs">
                {trend === "up" && (
                  <>
                    <div className="p-1 bg-green-500/20 rounded-lg">
                      <TrendingUp className="h-4 w-4 text-green-400" />
                    </div>
                    <span className="text-green-400 font-bold uppercase tracking-wider">Active</span>
                  </>
                )}
                {trend === "stable" && (
                  <>
                    <div className="p-1 bg-blue-500/20 rounded-lg">
                      <Activity className="h-4 w-4 text-blue-400" />
                    </div>
                    <span className="text-blue-400 font-bold uppercase tracking-wider">Stable</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

interface MetricCardProps {
  title: string;
  value: string;
  icon: React.ReactNode;
  gradient: string;
  subtitle?: string;
  animated?: boolean;
}

function MetricCard({ title, value, icon, gradient, subtitle, animated }: MetricCardProps) {
  return (
    <div className="relative group">
      <div className={`absolute -inset-0.5 bg-gradient-to-r ${gradient} rounded-xl blur opacity-20 group-hover:opacity-40 transition duration-300`}></div>
      
      <Card className={`relative overflow-hidden bg-black/30 backdrop-blur-md border border-white/10 shadow-xl hover:shadow-2xl transition-all duration-300 ${animated ? 'hover:scale-[1.02]' : ''}`}>
        <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent"></div>
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:10px_10px]"></div>
        
        <div className="relative p-5">
          <div className="flex items-start justify-between mb-3">
            <div className="relative">
              <div className={`absolute inset-0 bg-gradient-to-br ${gradient} rounded-xl blur-sm opacity-50`}></div>
              <div className={`relative p-2.5 bg-gradient-to-br ${gradient} rounded-xl shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                <div className="text-white">{icon}</div>
              </div>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold text-cyan-400/70 mb-1 uppercase tracking-wider">{title}</p>
            <p className={`text-3xl font-black bg-gradient-to-br ${gradient} bg-clip-text text-transparent ${animated ? 'animate-pulse' : ''} drop-shadow-lg`}>
              {value}
            </p>
            {subtitle && (
              <p className="text-xs text-gray-400 mt-2 font-medium">{subtitle}</p>
            )}
          </div>
        </div>
        <div className={`h-1 bg-gradient-to-r ${gradient} transform origin-left transition-transform duration-300 ${animated ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'} shadow-lg`} />
      </Card>
    </div>
  );
}

interface ModelStatsCardProps {
  modelName: string;
  stats: import("@/lib/api").ModelStats;
  formatNumber: (num: number) => string;
  formatCurrency: (amount: number) => string;
}

function ModelStatsCard({ modelName, stats, formatNumber, formatCurrency }: ModelStatsCardProps) {
  const errorRate = stats.requests > 0 ? (stats.errors / stats.requests) * 100 : 0;
  const timeSinceLastUsed = Date.now() - stats.lastUsed;
  const lastUsedText = timeSinceLastUsed < 60000 
    ? "Just now" 
    : timeSinceLastUsed < 3600000 
    ? `${Math.floor(timeSinceLastUsed / 60000)}m ago` 
    : `${Math.floor(timeSinceLastUsed / 3600000)}h ago`;

  return (
    <Card className="relative overflow-hidden bg-white border border-gray-200 shadow-sm hover:shadow-lg transition-all duration-300">
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg">
                <Database className="h-4 w-4 text-white" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">{modelName}</h3>
            </div>
            <p className="text-xs text-gray-500">{lastUsedText}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold bg-gradient-to-br from-indigo-500 to-purple-600 bg-clip-text text-transparent">
              {formatCurrency(stats.cost)}
            </p>
            <p className="text-xs text-gray-500">Total cost</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <p className="text-xs text-gray-600 mb-1">Requests</p>
            <p className="text-lg font-bold text-blue-600">{formatNumber(stats.requests)}</p>
          </div>
          <div className="text-center p-3 bg-cyan-50 rounded-lg">
            <p className="text-xs text-gray-600 mb-1">Input</p>
            <p className="text-lg font-bold text-cyan-600">{formatNumber(stats.inputTokens)}</p>
          </div>
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <p className="text-xs text-gray-600 mb-1">Output</p>
            <p className="text-lg font-bold text-green-600">{formatNumber(stats.outputTokens)}</p>
          </div>
          <div className="text-center p-3 bg-purple-50 rounded-lg">
            <p className="text-xs text-gray-600 mb-1">Total</p>
            <p className="text-lg font-bold text-purple-600">{formatNumber(stats.totalTokens)}</p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-gray-200">
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1">
              <Clock className="h-4 w-4 text-amber-600" />
              <span className="text-gray-700">{stats.avgLatencyMs.toFixed(0)}ms</span>
            </div>
            <div className={`flex items-center gap-1 ${errorRate > 5 ? 'text-red-600' : 'text-green-600'}`}>
              <AlertCircle className="h-4 w-4" />
              <span className="font-medium">{errorRate.toFixed(1)}% errors</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

interface ConnectionCardProps {
  connection: import("@/lib/api").ConnectionInfo;
  formatNumber: (num: number) => string;
}

function ConnectionCard({ connection, formatNumber }: ConnectionCardProps) {
  const duration = Date.now() - connection.startTime;
  const durationText = duration < 60000 
    ? `${Math.floor(duration / 1000)}s` 
    : duration < 3600000 
    ? `${Math.floor(duration / 60000)}m ${Math.floor((duration % 60000) / 1000)}s` 
    : `${Math.floor(duration / 3600000)}h ${Math.floor((duration % 3600000) / 60000)}m`;

  return (
    <Card className="bg-white border border-gray-200 shadow-sm hover:shadow-md transition-all duration-300">
      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          <div className="p-2 bg-gradient-to-br from-pink-500 to-rose-500 rounded-lg">
            <Users className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-mono text-gray-500 truncate">{connection.sessionId.slice(0, 16)}...</p>
            {connection.model && (
              <p className="text-sm font-semibold text-gray-900 mt-1">{connection.model}</p>
            )}
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">Duration:</span>
            <span className="font-medium text-gray-900">{durationText}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Requests:</span>
            <span className="font-medium text-gray-900">{connection.requestCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Input:</span>
            <span className="font-medium text-cyan-600">{formatNumber(connection.inputTokens)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Output:</span>
            <span className="font-medium text-green-600">{formatNumber(connection.outputTokens)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

