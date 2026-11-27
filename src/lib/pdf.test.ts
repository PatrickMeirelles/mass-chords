import { afterEach, describe, expect, it, vi } from 'vitest';

const destroyed: string[] = [];
let getDocumentCalls = 0;

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: ({ data }: { data: Uint8Array }) => {
    getDocumentCalls++;
    const name = new TextDecoder().decode(data);
    return { promise: Promise.resolve({ name, numPages: 1 }), destroy: async () => void destroyed.push(name) };
  },
}));
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.mjs' }));

const { PdfStore, outputScale } = await import('./pdf');

function mockFetch(handler: (url: string) => Response) {
  const fn = vi.fn(async (url: string) => handler(url));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  destroyed.length = 0;
  getDocumentCalls = 0;
});

const pdf = (body: string) => new Response(body, { headers: { 'Content-Type': 'application/pdf' } });

describe('PdfStore', () => {
  it('loads each URL once and shares the document', async () => {
    const fetchFn = mockFetch((url) => pdf(url));
    const store = new PdfStore();
    const [a, b] = await Promise.all([store.load('/a'), store.load('/a')]);
    expect(a).toBe(b);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(getDocumentCalls).toBe(1);
  });

  it('destroys documents outside the retained window', async () => {
    mockFetch((url) => pdf(url));
    const store = new PdfStore();
    await Promise.all(['/a', '/b', '/c'].map((u) => store.load(u)));
    store.retain(new Set(['/b']));
    await vi.waitFor(() => expect(destroyed.sort()).toEqual(['/a', '/c']));
    expect(store.has('/b')).toBe(true);
    expect(store.has('/a')).toBe(false);
  });

  it('forgets failed loads so they can be retried', async () => {
    let fail = true;
    mockFetch((url) => (fail ? new Response('boom', { status: 500 }) : pdf(url)));
    const store = new PdfStore();
    await expect(store.load('/x')).rejects.toThrow();
    fail = false;
    await expect(store.load('/x')).resolves.toMatchObject({ name: '/x' });
  });

  it('caps the canvas scale at 2', () => {
    expect(outputScale(3)).toBe(2);
    expect(outputScale(1.5)).toBe(1.5);
    expect(outputScale(0.5)).toBe(1);
  });
});
