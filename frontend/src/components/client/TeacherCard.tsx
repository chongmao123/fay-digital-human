import { useQuery } from '@tanstack/react-query';
import { EnvironmentOutlined, MailOutlined, ReadOutlined } from '@ant-design/icons';
import { clientRuntimeApi } from '@/api/clientRuntime';
import { USE_MOCK } from '@/api/http';

export function TeacherCard({ name, onFollowUp }: { name: string; onFollowUp: (question: string) => void }) {
  const { data } = useQuery({
    queryKey: ['teacherProfile', name],
    queryFn: ({ signal }) => clientRuntimeApi.teacherProfile(name, signal),
    retry: false,
    staleTime: 300_000,
  });
  if (!data) return null;
  const titles: Record<string, string> = { Professor: '教授', 'Associate Professor': '副教授', Lecturer: '讲师' };
  return (
    <section className="amber-teacher" aria-label={name + '的教师信息'}>
      <header>
        <span className="amber-portrait-icon">
          <ReadOutlined />
          {data.photo && /^https?:\/\/|^\/(?!\/)/i.test(data.photo) && (
            <img src={data.photo} referrerPolicy="no-referrer" alt="" onError={(e) => { e.currentTarget.hidden = true; }} />
          )}
        </span>
        <strong>{data.name}</strong>
        {data.title && <span>{titles[data.title] ?? data.title}</span>}
        {USE_MOCK && <small>虚构示例</small>}
      </header>
      {data.research && <p>{data.research}</p>}
      <details>
        <summary>查看详情</summary>
        {data.summary && <p>{data.summary}</p>}
        {data.room && <p><EnvironmentOutlined /> {data.room}</p>}
        {data.email && <p><MailOutlined /> {data.email}</p>}
        <button type="button" onClick={() => onFollowUp(name + '老师的')}>继续提问</button>
      </details>
    </section>
  );
}
