import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ResearchPage } from '../pages/ResearchPage';
import { researchRequest } from '../services/research';

vi.mock('../services/research', () => ({ researchRequest: vi.fn() }));

beforeEach(() => {
  vi.mocked(researchRequest).mockImplementation(async (path) => {
    if (path === '/catalog') return { macro: [{ id: 'GDP', name: 'GDP' }], availability: {} };
    if (path === '/snapshots') return [];
    if (path === '/sec') throw new Error('SEC EDGAR is disabled.');
    throw new Error('Unexpected request');
  });
});

function mount() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <ResearchPage />
    </QueryClientProvider>,
  );
}

it('reports disabled providers while keeping the import flow usable', async () => {
  mount();
  await screen.findByText('No saved research data yet · 暂无已保存研究数据。');
  fireEvent.change(screen.getByLabelText('SEC CIK · 公司编号'), { target: { value: '320193' } });
  fireEvent.click(screen.getByRole('button', { name: 'Fetch SEC & save · 获取并保存' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('SEC EDGAR is disabled.');
  fireEvent.click(
    screen.getByText('Malaysia / BNM / official data import · 马股、BNM 与官方资料导入'),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Load empty template · 加载空模板' }));
  const input = screen.getByLabelText('Official-data JSON · 官方资料 JSON') as HTMLTextAreaElement;
  expect(JSON.parse(input.value).reports[0].values.revenue).toBeNull();
  fireEvent.change(input, { target: { value: 'broken json' } });
  fireEvent.click(screen.getByRole('button', { name: 'Validate & import · 校验并导入' }));
  expect(await screen.findByText('Invalid JSON · JSON 格式无效。')).toBeInTheDocument();
  expect(researchRequest).not.toHaveBeenCalledWith('/imports', expect.anything());
});

it('reloads an archived financial snapshot using the selected as-of date', async () => {
  vi.mocked(researchRequest).mockImplementation(async (path) => {
    if (path === '/catalog') return { macro: [], availability: {} };
    if (path === '/snapshots')
      return [
        {
          id: 1,
          kind: 'financial',
          subject: 'TEST',
          provider: 'official_import',
          retrieved_at: '2025-03-02T00:00:00Z',
          fingerprint: 'test',
        },
      ];
    return {
      id: 1,
      subject: 'TEST',
      provider: 'official_import',
      retrieved_at: '2025-03-02T00:00:00Z',
      analysis: { reports: [] },
      fingerprint: 'test',
    };
  });
  mount();
  await screen.findByRole('option', { name: /TEST/ });
  fireEvent.change(screen.getByLabelText('As-of date · 截至日期'), {
    target: { value: '2025-01-01' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Apply date · 应用日期' }));
  fireEvent.change(screen.getByLabelText('Saved snapshot · 已存快照'), { target: { value: '1' } });
  expect(await screen.findByText('No eligible reports · 该日期暂无可用报告。')).toBeInTheDocument();
  expect(researchRequest).toHaveBeenCalledWith('/snapshots/1?as_of=2025-01-01');
});
