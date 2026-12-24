import React, { useEffect, useRef, useState } from 'react';
import { CloudOutlined, SunOutlined } from '@ant-design/icons';
import { clientRuntimeApi } from '@/api/clientRuntime';
import type { WeatherInfo } from '@/types/client';

interface DateWeatherWidgetProps {
  visible: boolean;
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

/**
 * 对应技术方案 4.3.5 日期天气规则：
 * 1. 默认显示无天气版本，接口有数据返回后再显示有天气版本
 * 2. 获取数据前每秒调用一次，获取成功后每30分钟调用一次
 * 3. 若临时断网/连续1分钟无数据返回，切回无天气版本并恢复每秒调用一次
 */
export const DateWeatherWidget: React.FC<DateWeatherWidgetProps> = ({ visible }) => {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const lastSuccessRef = useRef<number>(0);

  useEffect(() => {
    const clockTimer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(clockTimer);
  }, []);

  useEffect(() => {
    let active = true;
    let timerId: number | null = null;

    const scheduleNext = (delayMs: number) => {
      if (!active) return;
      timerId = window.setTimeout(pollWeather, delayMs);
    };

    const pollWeather = async () => {
      try {
        const data = await clientRuntimeApi.fetchWeather();
        if (!active) return;
        lastSuccessRef.current = Date.now();
        setWeather(data);
        // 获取成功后 30 分钟再次调用
        scheduleNext(30 * 60 * 1000);
      } catch {
        if (!active) return;
        const elapsedSinceSuccess = Date.now() - lastSuccessRef.current;
        if (lastSuccessRef.current > 0 && elapsedSinceSuccess >= 60 * 1000) {
          setWeather(null);
        }
        // 未获取到数据前（或断网后）每秒调用一次
        scheduleNext(1000);
      }
    };

    pollWeather();

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, []);

  if (!visible) return null;

  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekday = WEEKDAYS[now.getDay()];
  const timeStr = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <div className="amber-weather">
      <time>{timeStr}</time>
      <span>{month}月{day}日 {weekday}</span>
      {weather && (
        <span className="amber-forecast">
          {weather.icon === 'sunny' ? <SunOutlined /> : <CloudOutlined />}
          <strong>{weather.temperature}</strong>
          <span>{weather.city} · {weather.condition}</span>
        </span>
      )}
    </div>
  );
};
