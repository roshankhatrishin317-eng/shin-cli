import { useEffect, useRef } from 'react';
import { Card } from '@/components/ui/card';

interface TimeSeriesChartProps {
  data: {
    timestamps: number[];
    values: number[];
  };
  title: string;
  color: string;
  unit?: string;
  height?: number;
}

export function TimeSeriesChart({ data, title, color, unit = '', height = 200 }: TimeSeriesChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.timestamps.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    // Clear canvas
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Calculate dimensions
    const padding = { top: 10, right: 10, bottom: 30, left: 50 };
    const chartWidth = rect.width - padding.left - padding.right;
    const chartHeight = rect.height - padding.top - padding.bottom;

    // Find min/max values
    const maxValue = Math.max(...data.values, 1);
    const minValue = Math.min(...data.values, 0);
    const range = maxValue - minValue || 1;

    // Draw grid lines
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padding.top + (chartHeight / 5) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + chartWidth, y);
      ctx.stroke();

      // Draw y-axis labels
      const value = maxValue - (range / 5) * i;
      ctx.fillStyle = '#6b7280';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(value.toFixed(1), padding.left - 5, y + 3);
    }

    // Draw line chart
    if (data.values.length > 0) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';

      data.values.forEach((value, i) => {
        const x = padding.left + (chartWidth / (data.values.length - 1 || 1)) * i;
        const y = padding.top + chartHeight - ((value - minValue) / range) * chartHeight;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });

      ctx.stroke();

      // Draw area under line
      ctx.lineTo(padding.left + chartWidth, padding.top + chartHeight);
      ctx.lineTo(padding.left, padding.top + chartHeight);
      ctx.closePath();
      
      const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
      gradient.addColorStop(0, color + '40');
      gradient.addColorStop(1, color + '00');
      ctx.fillStyle = gradient;
      ctx.fill();
    }

    // Draw x-axis time labels
    ctx.fillStyle = '#6b7280';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    
    const labelCount = Math.min(5, data.timestamps.length);
    for (let i = 0; i < labelCount; i++) {
      const index = Math.floor((data.timestamps.length - 1) * (i / (labelCount - 1 || 1)));
      const x = padding.left + (chartWidth / (data.values.length - 1 || 1)) * index;
      const time = new Date(data.timestamps[index]);
      const timeStr = `${time.getHours()}:${time.getMinutes().toString().padStart(2, '0')}`;
      ctx.fillText(timeStr, x, rect.height - 10);
    }

  }, [data, color]);

  return (
    <div className="relative group">
      <div className="absolute -inset-0.5 bg-gradient-to-r from-cyan-500 to-blue-500 rounded-xl blur opacity-20 group-hover:opacity-40 transition duration-300"></div>
      
      <Card className="relative p-4 bg-black/30 backdrop-blur-md border border-white/10 shadow-xl hover:shadow-2xl transition-all duration-300">
        <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent rounded-xl"></div>
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:10px_10px] rounded-xl"></div>
        
        <div className="relative">
          <h3 className="text-xs font-bold text-cyan-400/80 mb-3 uppercase tracking-widest flex items-center gap-2">
            <div className="h-1 w-1 rounded-full bg-cyan-400 animate-ping"></div>
            {title}
          </h3>
          <canvas 
            ref={canvasRef} 
            style={{ width: '100%', height: `${height}px` }}
            className="w-full rounded-lg"
          />
        </div>
      </Card>
    </div>
  );
}

interface PieChartProps {
  data: Array<{ label: string; value: number; color: string }>;
  title: string;
  height?: number;
}

export function PieChart({ data, title, height = 250 }: PieChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, rect.width, rect.height);

    const centerX = rect.width / 3;
    const centerY = rect.height / 2;
    const radius = Math.min(centerX, centerY) - 20;

    const total = data.reduce((sum, item) => sum + item.value, 0);
    let currentAngle = -Math.PI / 2;

    // Draw pie slices
    data.forEach((item) => {
      const sliceAngle = (item.value / total) * 2 * Math.PI;

      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.arc(centerX, centerY, radius, currentAngle, currentAngle + sliceAngle);
      ctx.closePath();
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      currentAngle += sliceAngle;
    });

    // Draw legend
    const legendX = rect.width * 0.6;
    let legendY = 30;

    data.forEach((item, i) => {
      // Color box
      ctx.fillStyle = item.color;
      ctx.fillRect(legendX, legendY + i * 25, 15, 15);

      // Label
      ctx.fillStyle = '#374151';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(item.label, legendX + 20, legendY + i * 25 + 12);

      // Value
      const percentage = ((item.value / total) * 100).toFixed(1);
      ctx.fillStyle = '#6b7280';
      ctx.font = '11px sans-serif';
      ctx.fillText(`${percentage}%`, legendX + 20, legendY + i * 25 + 25);
    });

  }, [data]);

  return (
    <div className="relative group">
      <div className="absolute -inset-0.5 bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl blur opacity-20 group-hover:opacity-40 transition duration-300"></div>
      
      <Card className="relative p-4 bg-black/30 backdrop-blur-md border border-white/10 shadow-xl hover:shadow-2xl transition-all duration-300">
        <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent rounded-xl"></div>
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:10px_10px] rounded-xl"></div>
        
        <div className="relative">
          <h3 className="text-xs font-bold text-purple-400/80 mb-3 uppercase tracking-widest flex items-center gap-2">
            <div className="h-1 w-1 rounded-full bg-purple-400 animate-ping"></div>
            {title}
          </h3>
          <canvas 
            ref={canvasRef} 
            style={{ width: '100%', height: `${height}px` }}
            className="w-full rounded-lg"
          />
        </div>
      </Card>
    </div>
  );
}

interface BarChartProps {
  data: Array<{ label: string; value: number; color?: string }>;
  title: string;
  height?: number;
}

export function BarChart({ data, title, height = 250 }: BarChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, rect.width, rect.height);

    const padding = { top: 20, right: 20, bottom: 60, left: 60 };
    const chartWidth = rect.width - padding.left - padding.right;
    const chartHeight = rect.height - padding.top - padding.bottom;

    const maxValue = Math.max(...data.map(d => d.value), 1);
    const barWidth = chartWidth / data.length - 10;

    // Draw bars
    data.forEach((item, i) => {
      const barHeight = (item.value / maxValue) * chartHeight;
      const x = padding.left + (chartWidth / data.length) * i + 5;
      const y = padding.top + chartHeight - barHeight;

      // Bar
      ctx.fillStyle = item.color || '#3b82f6';
      ctx.fillRect(x, y, barWidth, barHeight);

      // Label
      ctx.fillStyle = '#374151';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(x + barWidth / 2, padding.top + chartHeight + 10);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText(item.label.length > 20 ? item.label.slice(0, 17) + '...' : item.label, 0, 0);
      ctx.restore();

      // Value
      ctx.fillStyle = '#6b7280';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.value.toFixed(0), x + barWidth / 2, y - 5);
    });

    // Y-axis
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padding.top + (chartHeight / 5) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + chartWidth, y);
      ctx.stroke();

      const value = maxValue - (maxValue / 5) * i;
      ctx.fillStyle = '#6b7280';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(value.toFixed(0), padding.left - 5, y + 3);
    }

  }, [data]);

  return (
    <div className="relative group">
      <div className="absolute -inset-0.5 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-xl blur opacity-20 group-hover:opacity-40 transition duration-300"></div>
      
      <Card className="relative p-4 bg-black/30 backdrop-blur-md border border-white/10 shadow-xl hover:shadow-2xl transition-all duration-300">
        <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent rounded-xl"></div>
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:10px_10px] rounded-xl"></div>
        
        <div className="relative">
          <h3 className="text-xs font-bold text-emerald-400/80 mb-3 uppercase tracking-widest flex items-center gap-2">
            <div className="h-1 w-1 rounded-full bg-emerald-400 animate-ping"></div>
            {title}
          </h3>
          <canvas 
            ref={canvasRef} 
            style={{ width: '100%', height: `${height}px` }}
            className="w-full rounded-lg"
          />
        </div>
      </Card>
    </div>
  );
}

