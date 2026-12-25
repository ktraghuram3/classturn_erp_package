export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session expired. Please reconnect with Google.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export interface DriveUploadItem {
  filename: string;
  content: string;
  mimeType?: string;
}

export interface DriveUploadResult {
  rootFolderId: string;
  rootFolderName: string;
  rootFolderCreated: boolean;
  subFolderId: string;
  subFolderName: string;
  subFolderUrl: string;
  uploadedFiles: Array<{
    id: string;
    name: string;
    action: 'created' | 'updated';
  }>;
}

export function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function normalizeDriveFolderName(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/[\\/]+/g, ' ');
  return cleaned || fallback;
}

export function buildMultipartUploadBody(
  metadata: Record<string, unknown>,
  content: string,
  mimeType = 'text/plain; charset=UTF-8',
  boundary = 'classturn_drive_boundary_2026'
): { body: string; contentType: string } {
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

async function driveFetchJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Google Drive request failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as T;
}

export async function findDriveFolderCaseInsensitive(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<{ id: string; name: string } | null> {
  const escaped = escapeDriveQueryValue(folderName);
  const parts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `trashed = false`,
    `name contains '${escaped}'`,
  ];
  if (parentId) {
    parts.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }
  const q = encodeURIComponent(parts.join(' and '));
  const data = await driveFetchJson<{ files?: Array<{ id: string; name: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=50`,
    accessToken
  );
  const targetLower = folderName.trim().toLowerCase();
  const exact = (data.files ?? []).find((f) => f.name.trim().toLowerCase() === targetLower);
  return exact ?? null;
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<{ id: string; name: string }> {
  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }
  return driveFetchJson<{ id: string; name: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
}

async function findFileInFolder(
  accessToken: string,
  filename: string,
  parentFolderId: string
): Promise<{ id: string; name: string } | null> {
  const q = encodeURIComponent(
    `name = '${escapeDriveQueryValue(filename)}' and '${escapeDriveQueryValue(parentFolderId)}' in parents and trashed = false`
  );
  const data = await driveFetchJson<{ files?: Array<{ id: string; name: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  return data.files?.[0] ?? null;
}

export async function uploadTextFileToDrive(
  accessToken: string,
  parentFolderId: string,
  item: DriveUploadItem
): Promise<{ id: string; name: string; action: 'created' | 'updated' }> {
  const mimeType = item.mimeType ?? 'text/plain; charset=UTF-8';
  const existing = await findFileInFolder(accessToken, item.filename, parentFolderId);

  if (existing) {
    const { body, contentType } = buildMultipartUploadBody(
      { name: item.filename, mimeType: 'text/plain' },
      item.content,
      mimeType
    );
    const updated = await driveFetchJson<{ id: string; name: string }>(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': contentType },
        body,
      }
    );
    return { id: updated.id, name: updated.name, action: 'updated' };
  }

  const { body, contentType } = buildMultipartUploadBody(
    { name: item.filename, parents: [parentFolderId], mimeType: 'text/plain' },
    item.content,
    mimeType
  );
  const created = await driveFetchJson<{ id: string; name: string }>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    }
  );
  return { id: created.id, name: created.name, action: 'created' };
}

export async function saveErpResearchPackToGoogleDrive(
  accessToken: string,
  options: {
    rootFolderName: string;
    subFolderName: string;
    files: DriveUploadItem[];
    onProgress?: (completed: number, total: number, currentFile: string) => void;
  }
): Promise<DriveUploadResult> {
  const cleanRoot = normalizeDriveFolderName(options.rootFolderName, 'classturn erp');
  const cleanSub = normalizeDriveFolderName(
    options.subFolderName,
    'Famous ERP Observations & Manuals'
  );

  let rootFolder = await findDriveFolderCaseInsensitive(accessToken, cleanRoot);
  let rootFolderCreated = false;
  if (!rootFolder) {
    rootFolder = await createDriveFolder(accessToken, cleanRoot);
    rootFolderCreated = true;
  }

  let subFolder = await findDriveFolderCaseInsensitive(accessToken, cleanSub, rootFolder.id);
  if (!subFolder) {
    subFolder = await createDriveFolder(accessToken, cleanSub, rootFolder.id);
  }

  const uploadedFiles: DriveUploadResult['uploadedFiles'] = [];
  for (let i = 0; i < options.files.length; i += 1) {
    const file = options.files[i];
    options.onProgress?.(i, options.files.length, file.filename);
    const saved = await uploadTextFileToDrive(accessToken, subFolder.id, file);
    uploadedFiles.push(saved);
  }
  options.onProgress?.(options.files.length, options.files.length, 'Complete');

  return {
    rootFolderId: rootFolder.id,
    rootFolderName: rootFolder.name,
    rootFolderCreated,
    subFolderId: subFolder.id,
    subFolderName: subFolder.name,
    subFolderUrl: `https://drive.google.com/drive/folders/${subFolder.id}`,
    uploadedFiles,
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function uploadBinaryFileToDrive(
  accessToken: string,
  parentFolderId: string,
  item: { filename: string; bytes: Uint8Array; mimeType: string }
): Promise<{ id: string; name: string; action: 'created' | 'updated' }> {
  const boundary = 'classturn_bin_boundary_2026';
  const existing = await findFileInFolder(accessToken, item.filename, parentFolderId);
  const metadata: Record<string, unknown> = existing
    ? { name: item.filename, mimeType: item.mimeType }
    : { name: item.filename, parents: [parentFolderId], mimeType: item.mimeType };

  const base64Body = uint8ToBase64(item.bytes);
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${item.mimeType}\r\n` +
    `Content-Transfer-Encoding: base64\r\n\r\n` +
    `${base64Body}\r\n` +
    `--${boundary}--`;

  const url = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name';

  const saved = await driveFetchJson<{ id: string; name: string }>(url, accessToken, {
    method: existing ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });

  return { id: saved.id, name: saved.name, action: existing ? 'updated' : 'created' };
}

export async function saveCampusBackupToGoogleDrive(
  accessToken: string,
  options: {
    rootFolderName: string;
    subFolderName: string;
    jsonFilename: string;
    jsonContent: string;
    xlsxFilename: string;
    xlsxBytes: Uint8Array;
  }
): Promise<DriveUploadResult> {
  const cleanRoot = normalizeDriveFolderName(options.rootFolderName, 'classturn erp');
  const cleanSub = normalizeDriveFolderName(
    options.subFolderName,
    'Campus Disaster Recovery Backups'
  );

  let rootFolder = await findDriveFolderCaseInsensitive(accessToken, cleanRoot);
  let rootFolderCreated = false;
  if (!rootFolder) {
    rootFolder = await createDriveFolder(accessToken, cleanRoot);
    rootFolderCreated = true;
  }

  let subFolder = await findDriveFolderCaseInsensitive(accessToken, cleanSub, rootFolder.id);
  if (!subFolder) {
    subFolder = await createDriveFolder(accessToken, cleanSub, rootFolder.id);
  }

  const uploadedJson = await uploadTextFileToDrive(accessToken, subFolder.id, {
    filename: options.jsonFilename,
    content: options.jsonContent,
    mimeType: 'application/json; charset=UTF-8',
  });

  const uploadedXlsx = await uploadBinaryFileToDrive(accessToken, subFolder.id, {
    filename: options.xlsxFilename,
    bytes: options.xlsxBytes,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  return {
    rootFolderId: rootFolder.id,
    rootFolderName: rootFolder.name,
    rootFolderCreated,
    subFolderId: subFolder.id,
    subFolderName: subFolder.name,
    subFolderUrl: `https://drive.google.com/drive/folders/${subFolder.id}`,
    uploadedFiles: [uploadedJson, uploadedXlsx],
  };
}
