import { getDocData, newId, setDocData } from './data';
import type { DiaryDay, DiaryPage } from './types';

export const emptyDiary = (date: string): DiaryDay => ({ date, pages: [{ id: newId(), html: '', updatedAt: Date.now() }] });

export async function savePage(date: string, pageId: string, html: string) {
  const day = (await getDocData<DiaryDay>('diary', date)) ?? { date, pages: [] };
  const exists = day.pages.some((p) => p.id === pageId);
  const pages: DiaryPage[] = exists
    ? day.pages.map((p) => (p.id === pageId ? { ...p, html, updatedAt: Date.now() } : p))
    : [...day.pages, { id: pageId, html, updatedAt: Date.now() }];
  await setDocData('diary', date, { date, pages });
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Used by the dashboard widget: add a quick thought to the end of today's last page. */
export async function appendThought(date: string, text: string) {
  const day = (await getDocData<DiaryDay>('diary', date)) ?? emptyDiary(date);
  const pages = day.pages.length ? [...day.pages] : emptyDiary(date).pages;
  const last = pages[pages.length - 1];
  const time = new Date().toTimeString().slice(0, 5);
  const para = `<div><b>${time}</b> — ${escapeHtml(text).replace(/\n/g, '<br>')}</div>`;
  pages[pages.length - 1] = { ...last, html: (last.html ? last.html + '<div><br></div>' : '') + para, updatedAt: Date.now() };
  await setDocData('diary', date, { date, pages });
}

export const plainText = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
