import React, { useState, useEffect } from 'react';
import { db, type LocalSale } from '../db';
import { useTheme } from '../ThemeContext';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { TrendingUp, Award, CreditCard, Clock, Calendar } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

type TimeFilter = '7days' | '4weeks' | '6months';

export const Analytics: React.FC = () => {
  const { theme } = useTheme();
  const [filter, setFilter] = useState<TimeFilter>('7days');
  const [sales, setSales] = useState<LocalSale[]>([]);

  // Chart data states
  const [lineChartData, setLineChartData] = useState<any>(null);
  const [barChartData, setBarChartData] = useState<any>(null);
  const [doughnutChartData, setDoughnutChartData] = useState<any>(null);
  const [hoursChartData, setHoursChartData] = useState<any>(null);

  // Load sales from db
  useEffect(() => {
    const loadSales = async () => {
      const allSales = await db.sales_history.toArray();
      // Sort sales by date ascending for chronologic reports
      allSales.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
      setSales(allSales);
    };
    loadSales();
    
    // Add Dexie hook to update analytics automatically on sale
    const handleSalesChange = () => {
      loadSales();
    };

    db.sales_history.hook('creating', handleSalesChange);
    return () => {
      db.sales_history.hook('creating').unsubscribe(handleSalesChange);
    };
  }, []);

  // Process data on sales or filter or theme change
  useEffect(() => {
    if (sales.length === 0) return;

    const isDark = theme === 'dark';
    const cyanAcent = '#06b6d4';
    const emeraldAcent = '#10b981';

    // Fallback dictionary for seeded sales in history that might not be in the current catalog
    const fallbackBuyPrices: Record<string, number> = {
      'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11': 85.00,
      'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22': 35.00,
      'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33': 55.00,
      'd3eebc99-9c0b-4ef8-bb6d-6bb9bd380a44': 180.00,
      'e4eebc99-9c0b-4ef8-bb6d-6bb9bd380a55': 1850.00,
      'f5eebc99-9c0b-4ef8-bb6d-6bb9bd380a66': 14.50,
      'a6eebc99-9c0b-4ef8-bb6d-6bb9bd380a77': 90.00,
      'b7eebc99-9c0b-4ef8-bb6d-6bb9bd380a88': 110.00,
      'c8eebc99-9c0b-4ef8-bb6d-6bb9bd380a99': 40.00,
      'd9eebc99-9c0b-4ef8-bb6d-6bb9bd380b00': 68.00
    };

    // Helper to calculate profit of a single item in a sale
    const getItemProfit = (item: any) => {
      const buyPrice = fallbackBuyPrices[item.producto_id] || (item.precio_unitario * 0.6); // default buy cost is 60% of sell price
      return (item.precio_unitario - buyPrice) * item.cantidad;
    };

    // ----------------------------------------------------
    // CHART 1: Balance General (Sales vs Net Profit)
    // ----------------------------------------------------
    const now = new Date();
    let startDate = new Date();
    
    if (filter === '7days') {
      startDate.setDate(now.getDate() - 7);
    } else if (filter === '4weeks') {
      startDate.setDate(now.getDate() - 28);
    } else {
      startDate.setMonth(now.getMonth() - 6);
    }

    const filteredSales = sales.filter((s) => new Date(s.fecha) >= startDate);
    
    // Group totals by date key (DD/MM for 7days/4weeks, MM/YY for 6months)
    const balanceGroups: Record<string, { totalSales: number; netProfit: number }> = {};

    filteredSales.forEach((sale) => {
      const d = new Date(sale.fecha);
      let key = '';
      if (filter === '6months') {
        key = d.toLocaleString('es-MX', { month: 'short', year: '2-digit' });
      } else {
        key = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      }

      if (!balanceGroups[key]) {
        balanceGroups[key] = { totalSales: 0, netProfit: 0 };
      }

      balanceGroups[key].totalSales += sale.total;
      
      let saleProfit = 0;
      sale.items.forEach((item) => {
        saleProfit += getItemProfit(item);
      });
      balanceGroups[key].netProfit += saleProfit;
    });

    const labels = Object.keys(balanceGroups);
    const totalSalesData = labels.map((k) => balanceGroups[k].totalSales);
    const netProfitData = labels.map((k) => balanceGroups[k].netProfit);

    setLineChartData({
      labels,
      datasets: [
        {
          label: 'Ventas Totales ($)',
          data: totalSalesData,
          borderColor: cyanAcent,
          backgroundColor: 'rgba(6, 182, 212, 0.1)',
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
          pointBackgroundColor: cyanAcent,
          pointBorderColor: isDark ? '#09090b' : '#ffffff',
          pointHoverRadius: 6,
        },
        {
          label: 'Ganancias Netas ($)',
          data: netProfitData,
          borderColor: emeraldAcent,
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
          pointBackgroundColor: emeraldAcent,
          pointBorderColor: isDark ? '#09090b' : '#ffffff',
          pointHoverRadius: 6,
        }
      ]
    });

    // ----------------------------------------------------
    // CHART 2: Top 10 Best Selling Products (Bar)
    // ----------------------------------------------------
    const productSalesMap: Record<string, { nombre: string; quantity: number }> = {};
    sales.forEach((sale) => {
      sale.items.forEach((item) => {
        if (!productSalesMap[item.producto_id]) {
          productSalesMap[item.producto_id] = { nombre: item.nombre, quantity: 0 };
        }
        productSalesMap[item.producto_id].quantity += item.cantidad;
      });
    });

    const sortedProducts = Object.values(productSalesMap)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10);

    setBarChartData({
      labels: sortedProducts.map((p) => p.nombre.length > 18 ? p.nombre.slice(0, 15) + '...' : p.nombre),
      datasets: [
        {
          label: 'Unidades Vendidas',
          data: sortedProducts.map((p) => p.quantity),
          backgroundColor: 'rgba(6, 182, 212, 0.75)',
          borderColor: cyanAcent,
          borderWidth: 1.5,
          borderRadius: 6,
          hoverBackgroundColor: cyanAcent
        }
      ]
    });

    // ----------------------------------------------------
    // CHART 3: Payment Methods (Doughnut)
    // ----------------------------------------------------
    const payments = { Efectivo: 0, Tarjeta: 0, Transferencia: 0 };
    sales.forEach((s) => {
      if (s.metodo_pago in payments) {
        payments[s.metodo_pago] += s.total;
      }
    });

    setDoughnutChartData({
      labels: ['Efectivo', 'Tarjeta', 'Transferencia'],
      datasets: [
        {
          data: [payments.Efectivo, payments.Tarjeta, payments.Transferencia],
          backgroundColor: [
            'rgba(16, 185, 129, 0.75)', // emerald
            'rgba(6, 182, 212, 0.75)',  // cyan
            'rgba(239, 68, 68, 0.75)'   // red
          ],
          borderColor: isDark ? '#09090b' : '#ffffff',
          borderWidth: 2,
          hoverOffset: 4
        }
      ]
    });

    // ----------------------------------------------------
    // CHART 4: Peak Hours Flow (Line)
    // ----------------------------------------------------
    // Operational hours: 8am (8) to 7pm (19)
    const hoursArray = Array.from({ length: 12 }, (_, idx) => idx + 8);
    const hourlyCounts = Array(12).fill(0);

    sales.forEach((sale) => {
      const saleHour = new Date(sale.fecha).getHours();
      const hourIndex = hoursArray.indexOf(saleHour);
      if (hourIndex !== -1) {
        hourlyCounts[hourIndex]++;
      }
    });

    setHoursChartData({
      labels: hoursArray.map((h) => `${h}:00`),
      datasets: [
        {
          label: 'Transacciones',
          data: hourlyCounts,
          borderColor: '#a855f7', // Purple
          backgroundColor: 'rgba(168, 85, 247, 0.08)',
          borderWidth: 2.5,
          tension: 0.4,
          fill: true,
          pointBackgroundColor: '#a855f7',
          pointBorderColor: isDark ? '#09090b' : '#ffffff'
        }
      ]
    });

  }, [sales, filter, theme]);

  // Chart Styling configuration (options object)
  const isDark = theme === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(9, 9, 11, 0.08)';
  const textColor = isDark ? '#a1a1aa' : '#52525b';

  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: textColor,
          font: { family: 'Outfit', size: 11, weight: '500' }
        }
      },
      tooltip: {
        padding: 10,
        cornerRadius: 8,
        titleFont: { family: 'Outfit', size: 12, weight: 'bold' },
        bodyFont: { family: 'Outfit', size: 12 }
      }
    },
    scales: {
      x: {
        grid: { color: gridColor },
        ticks: { color: textColor, font: { family: 'Outfit', size: 10 } }
      },
      y: {
        grid: { color: gridColor },
        ticks: { color: textColor, font: { family: 'Outfit', size: 10 } }
      }
    }
  };

  const doughnutOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right',
        labels: {
          color: textColor,
          font: { family: 'Outfit', size: 11, weight: '550' }
        }
      },
      tooltip: {
        padding: 10,
        cornerRadius: 8,
        titleFont: { family: 'Outfit', size: 12, weight: 'bold' },
        bodyFont: { family: 'Outfit', size: 12 }
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans">
      
      {/* Tab Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 border-b dark:border-zinc-800 border-zinc-200 pb-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight dark:text-white text-zinc-900">
            Centro de Comando de Analíticas
          </h2>
          <p className="text-xs dark:text-zinc-500 text-zinc-400 mt-0.5">
            Información financiera de balances y desempeño de caja en tiempo real
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-lg dark:bg-zinc-950 bg-zinc-100 border dark:border-zinc-850 border-zinc-200 shrink-0 self-start sm:self-auto">
          {(['7days', '4weeks', '6months'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setFilter(mode)}
              className={`py-1 px-3 text-xs font-bold uppercase rounded-md transition-all duration-200 cursor-pointer
                ${filter === mode
                  ? 'dark:bg-zinc-800 dark:text-cyan-400 dark:shadow-[0_0_8px_rgba(6,182,212,0.15)] bg-white text-cyan-600 shadow-sm'
                  : 'dark:text-zinc-400 text-zinc-600 hover:dark:text-zinc-200 hover:text-zinc-900'
                }`}
            >
              {mode === '7days' ? '7 Días' : mode === '4weeks' ? '4 Semanas' : '6 Meses'}
            </button>
          ))}
        </div>
      </div>

      {sales.length === 0 ? (
        <div className="rounded-2xl border p-12 text-center dark:bg-zinc-900/20 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
          <Calendar className="stroke-[1.2] text-zinc-400 dark:text-zinc-650 mx-auto" size={48} />
          <div>
            <h3 className="text-sm font-bold dark:text-white text-zinc-800">No hay ventas registradas todavía</h3>
            <p className="text-xs mt-1 dark:text-zinc-500 text-zinc-400 max-w-sm mx-auto">
              Procesa transacciones en el punto de venta o ve al panel de Administración para presionar el botón "Generar Historial Demo".
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Card 1: Balance General Financiero (Sales vs Profit) */}
          <div className="md:col-span-12 rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <TrendingUp size={15} className="text-cyan-500" /> Balance General Financiero (Ventas vs Margen)
            </h3>
            <div className="h-[280px]">
              {lineChartData && <Line data={lineChartData} options={chartOptions} />}
            </div>
          </div>

          {/* Card 2: Top 10 Best Sellers Bar chart */}
          <div className="md:col-span-6 rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <Award size={15} className="text-cyan-500" /> Top 10 de Productos Más Vendidos
            </h3>
            <div className="h-[240px]">
              {barChartData && <Bar data={barChartData} options={chartOptions} />}
            </div>
          </div>

          {/* Card 3: Payment Methods Doughnut chart */}
          <div className="md:col-span-6 rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <CreditCard size={15} className="text-cyan-500" /> Desglose por Métodos de Pago
            </h3>
            <div className="h-[240px] relative">
              {doughnutChartData && <Doughnut data={doughnutChartData} options={doughnutOptions} />}
            </div>
          </div>

          {/* Card 4: Peak Hours Flow chart */}
          <div className="md:col-span-12 rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <Clock size={15} className="text-cyan-500" /> Flujo de Horas Pico (Tráfico por Hora)
            </h3>
            <div className="h-[240px]">
              {hoursChartData && <Line data={hoursChartData} options={chartOptions} />}
            </div>
          </div>

        </div>
      )}

    </div>
  );
};
