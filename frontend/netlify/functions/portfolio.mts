import type { Config, Context } from '@netlify/functions';
import { getUser, verifyRequestOrigin } from '@netlify/identity';
import { getStore, getDeployStore } from '@netlify/blobs';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/netlify-db';
import { entries } from '../../db/schema.ts';
import {
  defaultCertificates, defaultEducation, defaultExperience, defaultProfile,
  defaultProjects, defaultServices, defaultSkills,
} from '../../src/data/defaultData.js';

type Item = Record<string, unknown> & { id: string | number };

const defaults: Record<string, Item[]> = {
  projects: defaultProjects, certificates: defaultCertificates, education: defaultEducation,
  experience: defaultExperience, services: defaultServices, skills: defaultSkills,
  profile: [{ ...defaultProfile, id: 'profile' }], contact: [],
};
const fields: Record<string, string[]> = {
  projects: 'title description technologies github_url live_url category status client_name start_date end_date duration team_size project_url highlights tags is_featured'.split(' '),
  certificates: ['title', 'organization', 'issue_date'],
  education: ['school_name', 'degree', 'department', 'start_year', 'end_year', 'description'],
  experience: ['company_name', 'position', 'start_date', 'end_date', 'is_current', 'responsibilities', 'technologies'],
  services: ['service_name', 'description', 'icon', 'price', 'duration', 'features', 'is_active', 'display_order'],
  skills: ['skill_name', 'category', 'proficiency'],
  profile: ['full_name', 'title', 'bio', 'objective', 'phone', 'email', 'location', 'github_url', 'linkedin_url', 'twitter_url', 'telegram_url'],
  contact: ['name', 'email', 'subject', 'message'],
};
const booleanFields = new Set(['is_featured', 'is_current', 'is_active']);
const numericFields = new Set(['team_size', 'display_order', 'proficiency']);
const imageTypes = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif']]);

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function message(text: string, status: number) {
  return json({ message: text }, status);
}

function files(context: Context) {
  return context.deploy.context === 'production'
    ? getStore({ name: 'portfolio-uploads', consistency: 'strong' })
    : getDeployStore({ consistency: 'strong' });
}

async function saveFile(context: Context, file: FormDataEntryValue | null, pdf: boolean) {
  if (!file || typeof file === 'string' || !file.size || file.size > 4 * 1024 * 1024) return null;
  const extension = pdf ? (file.type === 'application/pdf' ? 'pdf' : null) : imageTypes.get(file.type);
  if (!extension) return null;
  const key = `${crypto.randomUUID()}.${extension}`;
  await files(context).set(key, await file.arrayBuffer(), { metadata: { type: file.type } });
  return key;
}

function fieldValues(collection: string, input: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const field of fields[collection]) {
    const value = input[field];
    if (booleanFields.has(field) && (typeof value === 'boolean' || typeof value === 'string')) {
      data[field] = value === true || value === 'true';
    } else if (numericFields.has(field) && (typeof value === 'number' || typeof value === 'string')) {
      if (Number.isFinite(Number(value))) data[field] = Number(value);
    } else if (typeof value === 'string') {
      const trimmed = value.trim().slice(0, 10000);
      if (field.endsWith('_url') && trimmed && !/^https?:\/\//i.test(trimmed)) continue;
      data[field] = trimmed;
    }
  }
  return data;
}

export default async function handler(request: Request, context: Context) {
  const [, area, collection, id, action, extra] = new URL(request.url).pathname.replace(/\/$/, '').split('/');
  const method = request.method;
  const read = method === 'GET';

  try {
    if (area === 'uploads') {
      if (!read || id || !/^[\da-f-]{36}\.(jpg|png|gif|webp|pdf)$/.test(collection || '')) return message('Not found.', 404);
      const file = await files(context).getWithMetadata(collection, { type: 'arrayBuffer' });
      if (!file) return message('File not found.', 404);
      const headers = new Headers({ 'X-Content-Type-Options': 'nosniff' });
      if (collection.endsWith('.pdf')) {
        headers.set('Content-Type', 'application/pdf');
        headers.set('Content-Disposition', 'attachment; filename="resume.pdf"');
      } else {
        headers.set('Content-Type', String(file.metadata.type));
      }
      return new Response(file.data, { headers });
    }

    if (collection === 'health' && read && !id) return json({ status: 'ok' });

    const publicContact = collection === 'contact' && method === 'POST' && !id;
    if (!read) {
      try {
        verifyRequestOrigin(request);
      } catch {
        return message('Request origin is not allowed.', 403);
      }
    }
    if ((!read && !publicContact) || ['admin-session', 'stats', 'contact'].includes(collection) && !publicContact) {
      const user = await getUser();
      if (!user) return message('Please sign in.', 401);
      if (!user.roles?.includes('admin')) return message('This account does not have the admin role.', 403);
      if (collection === 'admin-session' && read && !id) return json({ name: user.name ?? user.email });
    }

    if (!(Object.hasOwn(defaults, collection) || collection === 'stats') || extra) return message('Not found.', 404);

    const db = drizzle({ schema: { entries } });
    const list = async (name: string) => {
      const items = new Map(defaults[name].map(item => [String(item.id), item]));
      const rows = await db.select().from(entries).where(eq(entries.collection, name));
      for (const row of rows) {
        if (row.deleted) items.delete(row.id);
        else items.set(row.id, { ...row.data, id: items.get(row.id)?.id ?? row.id });
      }
      const result = [...items.values()];
      return name === 'contact'
        ? result.sort((first, second) => String(second.created_at).localeCompare(String(first.created_at)))
        : result;
    };
    const save = async (recordId: string, data: Record<string, unknown>, deleted = false) => {
      await db.insert(entries).values({ collection, id: recordId, data, deleted })
        .onConflictDoUpdate({ target: [entries.collection, entries.id], set: { data, deleted } });
    };

    if (collection === 'stats') {
      if (!read || id) return message('Not found.', 404);
      const counts = await Promise.all(Object.keys(defaults).filter(name => name !== 'profile').map(async (name) => {
        const records = await list(name);
        return name === 'contact'
          ? { messages: records.length, unread_messages: records.filter(item => !item.is_read).length }
          : { [name]: records.length };
      }));
      return json(Object.assign({}, ...counts));
    }

    const records = await list(collection);
    const current = records.find(item => String(item.id) === (collection === 'profile' ? 'profile' : id));
    if (read) {
      if (action || (collection === 'profile' && id)) return message('Not found.', 404);
      if (collection === 'profile') return json(current ?? {});
      if (!id) return json(records);
      if (!current) return message('Not found.', 404);
      if (collection === 'projects') {
        await db.insert(entries).values({ collection, id, data: { ...current, views: Number(current.views ?? 0) + 1 } })
          .onConflictDoUpdate({ target: [entries.collection, entries.id], set: {
            data: sql`jsonb_set(${entries.data}, '{views}', to_jsonb(coalesce((${entries.data}->>'views')::integer, 0) + 1))`,
          } });
      }
      return json(current);
    }

    if (collection === 'contact' && method === 'PUT' && action === 'read' && current) {
      await save(id, { ...current, is_read: true });
      return json({ success: true });
    }
    if (method === 'DELETE' && id && !action && collection !== 'profile') {
      if (!current) return message('Not found.', 404);
      if (collection === 'contact' || !defaults[collection].some(item => String(item.id) === id)) {
        await db.delete(entries).where(and(eq(entries.collection, collection), eq(entries.id, id)));
      } else {
        await save(id, {}, true);
      }
      return json({ success: true });
    }

    const profileUpload = collection === 'profile' && method === 'POST' && ['upload-image', 'upload-resume'].includes(id) && !action;
    const create = method === 'POST' && !id && collection !== 'profile';
    const update = method === 'PUT' && !action && (collection === 'profile' ? !id : Boolean(id) && collection !== 'contact');
    if (!profileUpload && !create && !update) return message('Not found.', 404);
    if (update && !current) return message('Not found.', 404);

    const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
    const form = multipart ? await request.formData().catch(() => null) : null;
    const input = form ? Object.fromEntries(form) : await request.json().catch(() => null);
    if (!input || typeof input !== 'object' || Array.isArray(input)) return message('Invalid request body.', 400);
    const data = { ...current, ...fieldValues(collection, input) };
    if (collection === 'contact') {
      if (!data.name || !data.subject || !data.message || typeof data.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        return message('Enter a name, valid email, subject, and message.', 400);
      }
      const recordId = crypto.randomUUID();
      await save(recordId, { ...data, created_at: new Date().toISOString(), is_read: false });
      return json({ id: recordId, success: true, emailSent: false }, 201);
    }
    if (profileUpload || (form && ['projects', 'certificates'].includes(collection) && form.has('image'))) {
      const resume = id === 'upload-resume';
      const file = await saveFile(context, form?.get(resume ? 'resume' : 'image') ?? null, resume);
      if (!file) return message(resume ? 'Select a PDF under 4 MB.' : 'Select a JPG, PNG, GIF, or WebP under 4 MB.', 400);
      const field = collection === 'profile' ? (resume ? 'resume_file' : 'profile_image') : collection === 'projects' ? 'image' : 'certificate_image';
      data[field] = file;
      if (collection === 'profile') data.updated_at = new Date().toISOString();
    }
    const recordId = collection === 'profile' ? 'profile' : create ? crypto.randomUUID() : id;
    await save(recordId, data);
    return json(collection === 'profile' ? { profile: data } : { ...data, id: recordId }, create ? 201 : 200);
  } catch (error) {
    console.error('Portfolio API failed', error instanceof Error ? error.name : 'Unknown error');
    return message('The portfolio API is temporarily unavailable.', 503);
  }
}

export const config: Config = { path: ['/api/*', '/uploads/*'] };
