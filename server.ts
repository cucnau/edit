import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, HarmCategory, HarmBlockThreshold } from '@google/genai';

try {
  (process as unknown as { loadEnvFile?: () => void }).loadEnvFile?.();
} catch {
  // Bỏ qua nếu không có file .env cục bộ
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_APPROVER_EMAIL = 'cucnau01@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

const loadFirebaseAppletConfig = (): FirebaseAppletConfig => {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
};

const firebaseAppletConfig = loadFirebaseAppletConfig();
const FIREBASE_PROJECT_ID =
  (process.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId || '').trim();
const FIREBASE_DATABASE_ID =
  (process.env.VITE_FIREBASE_DATABASE_ID || firebaseAppletConfig.firestoreDatabaseId || '(default)').trim();

let cachedGoogleCerts: Record<string, string> = {};
let cachedCertsExpiresAt = 0;

const fetchGooglePublicCerts = async (): Promise<Record<string, string>> => {
  const now = Date.now();
  if (cachedCertsExpiresAt > now && Object.keys(cachedGoogleCerts).length > 0) {
    return cachedGoogleCerts;
  }

  const response = await fetch(GOOGLE_CERTS_URL, { method: 'GET' });
  if (!response.ok) {
    throw new Error(`Không thể tải chứng chỉ xác thực Google (HTTP ${response.status}).`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, parseInt(maxAgeMatch[1], 10)) : 300;
  cachedGoogleCerts = certs;
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return certs;
};

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const verifyFirebaseIdToken = async (idToken: string): Promise<VerifiedFirebaseToken | null> => {
  if (!idToken || !FIREBASE_PROJECT_ID) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) return null;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    let certs = await fetchGooglePublicCerts();
    let pem = certs[header.kid];
    if (!pem) {
      cachedCertsExpiresAt = 0;
      certs = await fetchGooglePublicCerts();
      pem = certs[header.kid];
    }
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(pem, Buffer.from(signatureB64, 'base64url'));
    if (!signatureValid) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
};

const checkUserApprovedInFirestore = async (uid: string, idToken: string): Promise<boolean> => {
  if (!FIREBASE_PROJECT_ID || !uid || !idToken) return false;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/accessApprovals/${encodeURIComponent(uid)}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!response.ok) return false;
  const docData = (await response.json()) as {
    fields?: { status?: { stringValue?: string } };
  };
  return docData?.fields?.status?.stringValue === 'approved';
};

const extractBearerToken = (req: Request): string => {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
};

const requireAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Bạn cần đăng nhập tài khoản Google để sử dụng tính năng AI.' });
    return;
  }

  const verified = await verifyFirebaseIdToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Phiên đăng nhập Firebase không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  if (!verified.emailVerified || !verified.email) {
    res.status(403).json({ error: 'Email tài khoản chưa được xác minh.' });
    return;
  }

  if (verified.email === ADMIN_APPROVER_EMAIL) {
    next();
    return;
  }

  const approved = await checkUserApprovedInFirestore(verified.uid, token).catch(() => false);
  if (!approved) {
    res.status(403).json({ error: 'Tài khoản chưa được quản trị viên duyệt quyền truy cập.' });
    return;
  }

  next();
};

interface CustomTerm {
  id: string;
  novelId?: string;
  term: string;
  meaning: string;
  category?: string;
}

interface Character {
  id: string;
  novelId?: string;
  chineseName: string;
  vietName: string;
  pronouns: string;
  description: string;
}

interface Relationship {
  id: string;
  novelId?: string;
  charA: string;
  charB: string;
  callAtoB: string;
  callBtoA: string;
}

interface VocabItem {
  term: string;
  pinyin: string;
  hanViet: string;
  meaning: string;
  explanation: string;
}

interface TranslationSegment {
  source: string;
  natural: string;
  quick: string;
  deepl?: string;
}

interface TranslationResponse {
  segments: TranslationSegment[];
  sinoVietnamese: string;
  vocabulary: VocabItem[];
  naturalTranslation: string;
  quickTrans: string;
  deeplTranslation?: string;
  modelUsed?: string;
}

let aiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

const getAiClient = (): GoogleGenAI => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Máy chủ chưa được cấu hình GEMINI_API_KEY.');
  }
  if (aiClient && cachedApiKey === apiKey) {
    return aiClient;
  }
  cachedApiKey = apiKey;
  aiClient = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      apiVersion: 'v1beta',
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return aiClient;
};

// Danh sách các model ưu tiên thử nghiệm theo thứ tự khi gặp lỗi
const FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-3.1-pro-preview',
  'gemini-pro-latest',
];

const MIN_REQUEST_INTERVAL = 250;

const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
];

const translationSchema = {
  type: Type.OBJECT,
  properties: {
    segments: {
      type: Type.ARRAY,
      description: 'Danh sách các đoạn văn ứng với từng dòng của văn bản gốc.',
      items: {
        type: Type.OBJECT,
        properties: {
          lineIndex: {
            type: Type.INTEGER,
            description: 'Số thứ tự dòng tương ứng (1-indexed). Ví dụ dòng [L1] thì lineIndex là 1, dòng [L2] là 2.',
          },
          natural: { type: Type.STRING, description: 'Bản dịch mượt.' },
        },
        required: ['lineIndex', 'natural'],
      },
    },
    vocabulary: {
      type: Type.ARRAY,
      description: 'Danh sách từ vựng quan trọng.',
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          pinyin: { type: Type.STRING },
          hanViet: { type: Type.STRING },
          meaning: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ['term', 'pinyin', 'hanViet', 'meaning', 'explanation'],
      },
    },
  },
  required: ['segments', 'vocabulary'],
};

let lastRequestTime = 0;
let globalCooldownUntil = 0;
let quotaChain: Promise<void> = Promise.resolve();
const waitForQuota = (): Promise<void> => {
  const next = quotaChain.then(async () => {
    const now = Date.now();
    const targetTime = Math.max(lastRequestTime + MIN_REQUEST_INTERVAL, globalCooldownUntil);
    if (targetTime > now) {
      await new Promise((resolve) => setTimeout(resolve, targetTime - now));
    }
    lastRequestTime = Date.now();
  });
  quotaChain = next.catch(() => {});
  return next;
};

const disabledModelsForSession = new Set<string>();
let preferredModelId: string | null = null;

const cleanJsonString = (str: string) => {
  return str.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim();
};

const parseRetryDelayMs = (message: string): number | null => {
  const retryMatch =
    message.match(/retry in\s+([\d.]+)\s*s/i) ||
    message.match(/Please retry in\s+([\d.]+)\s*s/i);
  if (!retryMatch) return null;
  const parsedSeconds = parseFloat(retryMatch[1]);
  if (isNaN(parsedSeconds)) return null;
  return Math.max(1500, Math.ceil(parsedSeconds * 1000) + 1000);
};

const getOrderedActiveModels = (): string[] => {
  const activeModels = FALLBACK_MODELS.filter((m) => !disabledModelsForSession.has(m));
  const baseModels = activeModels.length > 0 ? activeModels : [...FALLBACK_MODELS];
  if (activeModels.length === 0) {
    disabledModelsForSession.clear();
  }
  if (preferredModelId && baseModels.includes(preferredModelId)) {
    return [preferredModelId, ...baseModels.filter((m) => m !== preferredModelId)];
  }
  return baseModels;
};

const performApiCallWithFallback = async (
  prompt: string
): Promise<TranslationResponse & { modelUsed: string }> => {
  let lastError: unknown = null;
  let lastMeaningfulError: unknown = null;
  const maxRounds = 3;

  for (let round = 1; round <= maxRounds; round++) {
    const modelsToTry = getOrderedActiveModels();

    let roundHadRetryableError = false;
    let minSuggestedWaitMs: number | null = null;
    let sawRateLimitThisRound = false;

    for (const modelId of modelsToTry) {
      const maxAttemptsForModel = round === 1 ? 1 : 2;
      for (let attempt = 1; attempt <= maxAttemptsForModel; attempt++) {
        try {
          await waitForQuota();
          const apiConfig: Record<string, unknown> = {
            responseMimeType: 'application/json',
            responseSchema: translationSchema,
            safetySettings: SAFETY_SETTINGS,
          };
          if (!modelId.startsWith('gemini-4-')) {
            apiConfig.temperature = 0.1;
          }
          const response = await getAiClient().models.generateContent({
            model: modelId,
            contents: prompt,
            config: apiConfig,
          });

          const text = response.text;
          if (!text) throw new Error('AI không phản hồi');

          const cleaned = cleanJsonString(text);
          const parsed = JSON.parse(cleaned) as TranslationResponse;
          preferredModelId = modelId;
          return { ...parsed, modelUsed: modelId };
        } catch (e: unknown) {
          const message = e instanceof Error ? e.message : String(e || '');
          console.warn(`[Vòng ${round}/${maxRounds}] Model ${modelId} thất bại (Lần ${attempt}):`, message);
          lastError = e;

          const isNotFound =
            message.includes('404') ||
            message.includes('NOT_FOUND') ||
            message.includes('is not found');
          const isZeroQuota = message.includes('limit: 0');

          if (isNotFound || isZeroQuota) {
            disabledModelsForSession.add(modelId);
            if (preferredModelId === modelId) preferredModelId = null;
            break;
          }

          lastMeaningfulError = e;

          const isKeyInvalid =
            message.includes('API_KEY_INVALID') ||
            message.includes('API key not valid');
          if (isKeyInvalid) {
            throw new Error(message);
          }

          const isRateLimited =
            message.includes('429') ||
            message.includes('quota') ||
            message.includes('RESOURCE_EXHAUSTED');
          const isUnavailable =
            message.includes('503') ||
            message.includes('high demand') ||
            message.includes('UNAVAILABLE');
          const isRetryable = isRateLimited || isUnavailable;

          if (isRetryable) {
            roundHadRetryableError = true;
            if (isRateLimited) sawRateLimitThisRound = true;
            const parsedWait = parseRetryDelayMs(message);
            if (parsedWait !== null) {
              minSuggestedWaitMs =
                minSuggestedWaitMs === null ? parsedWait : Math.min(minSuggestedWaitMs, parsedWait);
            }

            if (attempt < maxAttemptsForModel && parsedWait !== null && parsedWait <= 6000) {
              await new Promise((r) => setTimeout(r, parsedWait));
              continue;
            }
            break;
          }

          if (attempt < maxAttemptsForModel) {
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          break;
        }
      }
    }

    if (!roundHadRetryableError || round >= maxRounds) {
      break;
    }

    const roundCooldownMs =
      minSuggestedWaitMs !== null
        ? Math.min(62000, Math.max(4000, minSuggestedWaitMs))
        : sawRateLimitThisRound
        ? round === 1
          ? 12000
          : 35000
        : 4000;

    console.log(
      `Các model đang bận/chạm giới hạn tạm thời. Tự động đợi ${Math.ceil(roundCooldownMs / 1000)} giây rồi thử lại (Vòng ${round + 1}/${maxRounds})...`
    );
    globalCooldownUntil = Math.max(globalCooldownUntil, Date.now() + roundCooldownMs);
    await new Promise((r) => setTimeout(r, roundCooldownMs));
  }

  const finalError = lastMeaningfulError || lastError;
  const lastMessage = finalError instanceof Error ? finalError.message : '';
  if (lastMessage.includes('Unterminated string') || lastMessage.includes('Unexpected end')) {
    throw new Error('Văn bản quá dài khiến AI bị quá tải dữ liệu. Hãy chia nhỏ văn bản (tầm 15-20 dòng) để AI dịch đầy đủ nhất.');
  }
  if (lastMessage.includes('503') || lastMessage.includes('high demand') || lastMessage.includes('UNAVAILABLE')) {
    throw new Error('Máy chủ Gemini AI đang quá tải tạm thời (503) sau nhiều lần tự động thử lại.');
  }
  if (lastMessage.includes('429') || lastMessage.includes('RESOURCE_EXHAUSTED') || lastMessage.includes('quota')) {
    throw new Error('API key vẫn đang bị giới hạn lượt gọi từ Google (429) sau khi đã tự động chờ và thử lại nhiều lần.');
  }

  throw new Error(lastMessage || 'Tất cả các model AI đều không thể phản hồi lúc này.');
};

const translateTextServer = async (
  text: string,
  customDictionary: CustomTerm[] = [],
  characters: Character[] = [],
  relationships: Relationship[] = []
): Promise<TranslationResponse & { modelUsed: string }> => {
  if (!text.trim()) throw new Error('Vui lòng nhập văn bản.');

  const inputLines = text.split('\n');
  const chunks: string[][] = [];
  let currentChunk: string[] = [];
  let currentCharCount = 0;

  for (const line of inputLines) {
    if (currentChunk.length >= 30 || currentCharCount + line.length > 2000) {
      if (currentChunk.length > 0) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentCharCount = 0;
      }
    }
    currentChunk.push(line);
    currentCharCount += line.length;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  const getNormalizedLineIndex = (val: unknown): number | null => {
    if (typeof val === 'number') return Math.floor(val);
    if (typeof val === 'string') {
      const cleaned = val.trim();
      const match = cleaned.match(/\d+/);
      if (match) {
        return parseInt(match[0], 10);
      }
    }
    return null;
  };

  const MAX_CONCURRENT_CHUNKS = 3;
  const chunkResults: Array<{
    segments: { source: string; natural: string; quick: string }[];
    vocabulary: VocabItem[];
    modelUsed: string;
  }> = new Array(chunks.length);

  let nextChunkIdx = 0;
  const processChunk = async (i: number) => {
    const chunkLines = chunks[i];
    const chunkLineCount = chunkLines.length;
    const chunkCharCount = chunkLines.reduce((acc, line) => acc + line.length, 0);

    const vocabTarget = Math.max(5, Math.min(40, Math.floor(chunkCharCount / 40)));

    const contextPrompt = `Bạn là chuyên gia dịch thuật Trung-Việt cho tiểu thuyết.
YÊU CẦU NGHIÊM NGẶT VỀ CẤU TRÚC:
1. Văn bản này có đúng CHÍNH XÁC ${chunkLineCount} dòng, được đánh dấu từ [L1] đến [L${chunkLineCount}]. Bạn PHẢI dịch từng dòng độc lập và trả về mảng "segments" chứa bản dịch tương ứng.
2. Với mỗi segment, bạn PHẢI gán đúng "lineIndex" tương ứng với số thứ tự của dòng gốc trong khối văn bản này (từ 1 đến ${chunkLineCount}). Ví dụ: dòng [L1] có lineIndex là 1, dòng [L2] là 2.
3. Mỗi dòng gốc (từ [L1] đến [L${chunkLineCount}]) PHẢI tương ứng với ĐÚNG 1 phần tử (segment) duy nhất trong mảng "segments", có "lineIndex" tương ứng. TUYỆT ĐỐI KHÔNG ĐƯỢC phép tách một dòng gốc thành nhiều segment nhỏ hơn trong mảng, và TUYỆT ĐỐI KHÔNG ĐƯỢC gộp nhiều dòng gốc vào chung một segment. Bản dịch của toàn bộ dòng gốc đó phải nằm trọn vẹn trong thuộc tính "natural" của segment đó.
4. Nếu dòng gốc trống, segment tương ứng vẫn phải tồn tại trong "segments" với "natural" rỗng.
5. Dựa trên độ dài văn bản (${chunkCharCount} ký tự), trích xuất khoảng ${vocabTarget} từ vựng vào mảng "vocabulary". 
   ƯU TIÊN TRÍCH XUẤT TRIỆT ĐỂ: Bạn PHẢI quét toàn bộ văn bản và đưa TẤT CẢ các tên riêng (nhân vật chưa có trong danh sách, địa danh, môn phái, chiêu thức, vật phẩm đặc thù) vào vocabulary để người dùng tra cứu. Không được bỏ sót bất kỳ thực thể danh từ riêng nào.

YÊU CẦU BẮT BUỘC VỀ DỊCH THUẬT (PHẢI TUÂN THỦ 100%):
1. Bạn PHẢI sử dụng ĐÚNG các từ vựng, tên nhân vật, đại từ nhân xưng và quy tắc xưng hô được cung cấp dưới đây trong bản dịch "natural". Nếu vi phạm, bản dịch sẽ bị coi là lỗi nghiêm trọng.
2. NGUYÊN TẮC DẤU NGOẶC:
- Nếu dòng gốc dùng cặp dấu ngoặc vuông [ và ], bản dịch "natural" của dòng đó BẮT BUỘC phải sử dụng đúng cặp dấu ngoặc vuông [ và ] (TUYỆT ĐỐI KHÔNG ĐƯỢC đổi thành 【 và 】 hay bất kỳ dấu nào khác).
- Nếu dòng gốc dùng cặp dấu ngoặc ô đen 【 và 】, bản dịch "natural" của dòng đó BẮT BUỘC phải sử dụng đúng cặp dấu 【 và 】 (TUYỆT ĐỐI KHÔNG ĐƯỢC đổi thành [ và ] hay bất kỳ dấu nào khác).
- Đảm bảo giữ nguyên vẹn cấu trúc và nội dung đặt trong các dấu ngoặc tương ứng với ngữ cảnh dịch thuật của chúng.
3. TUYỆT ĐỐI KHÔNG ĐƯỢC GIỮ NGUYÊN HOẶC ĐỂ LẪN bất kỳ ký tự tiếng Trung/chữ Hán nào (như 捕食, 吞噬, v.v.) trong bản dịch "natural". Tất cả các từ tiếng Trung xuất hiện trong văn bản gốc (hoặc trong câu hỗn hợp) đều PHẢI được dịch hoàn toàn sang tiếng Việt tự nhiên, phù hợp với ngữ cảnh tiểu thuyết (Ví dụ: "捕食" -> "săn mồi", "吞噬" -> "nuốt chửng" hoặc "thôn phệ"). Bản dịch đầu ra cuối cùng phải hoàn toàn viết bằng chữ Quốc ngữ tiếng Việt.
4. NGHIÊM CẤM TỰ Ý THAY THẾ HOẶC ĐỒNG NHẤT TÊN NHÂN VẬT:
- Bạn PHẢI dịch chính xác nguyên văn chữ Hán của tên nhân vật xuất hiện ở câu gốc.
- TUYỆT ĐỐI KHÔNG ĐƯỢC tự ý suy diễn để thay thế hoặc đồng nhất tên biệt danh, tên tài khoản game, tên gọi khác thành tên thật (hoặc ngược lại).
- Ví dụ cụ thể: Nếu câu gốc xuất hiện tên tài khoản trong game hoặc biệt danh "周而复始" (Chu Nhi Phục Thủy), bạn PHẢI dịch chính xác là "Chu Nhi Phục Thủy", TUYỆT ĐỐI KHÔNG được tự ý đổi nó thành tên thật là "Chu Tùy" (周随) trong bản dịch, cho dù bạn biết họ là cùng một người từ danh sách nhân vật/bối cảnh. Tuân thủ chính xác 100% chữ Hán gốc của tên riêng xuất hiện trong câu.
5. PHÂN BIỆT RÕ RÀNG VÀ BẮT BUỘC ƯU TIÊN KHO TỪ VỰNG SO VỚI TÊN NHÂN VẬT:
- Danh sách "Từ vựng đặc biệt" (kho từ vựng) chứa các từ ngữ, chiêu thức, vật phẩm, danh từ riêng... BẮT BUỘC phải dịch đúng 100% sang nghĩa tiếng Việt đã quy định khi chữ Hán đó xuất hiện.
- Danh sách "Nhân vật" CHỈ dùng khi đúng tên nhân vật xuất hiện. TUYỆT ĐỐI KHÔNG ĐƯỢC nhầm lẫn hoặc lấy tên nhân vật để dịch đè lên các từ vựng/chiêu thức/vật phẩm có chứa từ ngữ gần giống hoặc nằm trong "Từ vựng đặc biệt".
- Trường hợp chữ Hán trùng hoặc có thành tố giống nhau, PHẢI ƯU TIÊN ÁP DỤNG NGHĨA TRONG "TỪ VỰNG ĐẶC BIỆT".

BỐI CẢNH & TỪ ĐIỂN CỦA TÁC PHẨM (ƯU TIÊN TỐI ĐA):
${customDictionary.length > 0 ? `- Từ vựng đặc biệt: ${customDictionary.map((item) => `"${item.term}" PHẢI DỊCH LÀ "${item.meaning}"`).join(', ')}` : ''}
${characters.length > 0 ? `- Nhân vật: ${characters.map((c) => `"${c.chineseName}" PHẢI DỊCH LÀ "${c.vietName}" (Đại từ nhân xưng: ${c.pronouns})`).join('\n  ')}` : ''}
${relationships.length > 0 ? `- Xưng hô:\n  ${relationships.map((r) => `Giữa "${r.charA}" và "${r.charB}": "${r.charA}" gọi "${r.charB}" là "${r.callAtoB}", và "${r.charB}" gọi "${r.charA}" là "${r.callBtoA}"`).join('\n  ')}` : ''}
`;

    const textWithIndex = chunkLines.map((line, idx) => `[L${idx + 1}]: ${line}`).join('\n');
    const prompt = `${contextPrompt}\n\nDịch ${chunkLineCount} dòng sau:\n${textWithIndex}`;

    console.log(`Đang xử lý chunk ${i + 1}/${chunks.length} (${chunkLineCount} dòng, ${chunkCharCount} ký tự)`);

    const result = await performApiCallWithFallback(prompt);

    const chunkSegments = Array.from({ length: chunkLineCount }, (_, idx) => ({
      source: chunkLines[idx],
      natural: '',
      quick: '',
    }));

    const apiSegments = (result.segments || []) as Array<{ lineIndex?: unknown; natural?: string }>;

    const hasLineIndices = apiSegments.some((seg) => {
      const idx = getNormalizedLineIndex(seg?.lineIndex);
      return idx !== null && idx >= 1 && idx <= chunkLineCount;
    });

    if (hasLineIndices) {
      for (const seg of apiSegments) {
        const rawIdx = getNormalizedLineIndex(seg?.lineIndex);
        if (rawIdx !== null) {
          const idx = rawIdx - 1;
          if (idx >= 0 && idx < chunkLineCount) {
            const naturalPart = (seg.natural || '').trim();
            if (naturalPart) {
              chunkSegments[idx].natural = chunkSegments[idx].natural
                ? `${chunkSegments[idx].natural} ${naturalPart}`
                : naturalPart;
            }
          }
        }
      }
    } else {
      for (let idx = 0; idx < chunkLineCount; idx++) {
        const seg = apiSegments[idx];
        if (seg) {
          chunkSegments[idx].natural = (seg.natural || '').trim();
        }
      }
    }

    chunkResults[i] = {
      segments: chunkSegments,
      vocabulary: result.vocabulary || [],
      modelUsed: result.modelUsed,
    };
  };

  nextChunkIdx = 0;
  if (!preferredModelId && chunks.length > 1) {
    nextChunkIdx = 1;
    await processChunk(0);
  }

  const remainingChunks = chunks.length - nextChunkIdx;
  if (remainingChunks > 0) {
    const workerCount = Math.min(MAX_CONCURRENT_CHUNKS, remainingChunks);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (nextChunkIdx < chunks.length) {
          const currentIdx = nextChunkIdx++;
          await processChunk(currentIdx);
        }
      })
    );
  }

  let allSegments: Array<{ source: string; natural: string; quick: string }> = [];
  const allVocabulary: VocabItem[] = [];
  let firstModelUsed = '';

  for (let i = 0; i < chunkResults.length; i++) {
    const chunkRes = chunkResults[i];
    if (!chunkRes) continue;
    if (!firstModelUsed && chunkRes.modelUsed) firstModelUsed = chunkRes.modelUsed;
    allSegments = allSegments.concat(chunkRes.segments);
    for (const v of chunkRes.vocabulary) {
      if (!allVocabulary.some((existing) => existing.term === v.term)) {
        allVocabulary.push(v);
      }
    }
  }

  const synchronizedSegments = inputLines.map((originalLine, index) => {
    const aiSeg = allSegments[index];
    return {
      source: originalLine,
      natural: aiSeg?.natural || '',
      quick: '',
      deepl: '',
    };
  });

  return {
    segments: synchronizedSegments,
    sinoVietnamese: '',
    vocabulary: allVocabulary,
    naturalTranslation: synchronizedSegments.map((s) => s.natural).join('\n'),
    quickTrans: '',
    deeplTranslation: '',
    modelUsed: firstModelUsed || 'unknown',
  };
};

const quickLookupServer = async (
  term: string
): Promise<{ pinyin: string; hanViet: string; meaning: string }> => {
  await waitForQuota();
  const prompt = `Tra từ: "${term.trim()}". Trả về JSON: pinyin, hanViet, meaning.`;
  const schema = {
    type: Type.OBJECT,
    properties: {
      pinyin: { type: Type.STRING },
      hanViet: { type: Type.STRING },
      meaning: { type: Type.STRING },
    },
    required: ['pinyin', 'hanViet', 'meaning'],
  };

  const lookupModels = [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
  ];
  for (const modelId of lookupModels) {
    try {
      const apiConfig: Record<string, unknown> = {
        responseMimeType: 'application/json',
        responseSchema: schema,
      };
      if (!modelId.startsWith('gemini-4-')) {
        apiConfig.temperature = 0.1;
      }
      const response = await getAiClient().models.generateContent({
        model: modelId,
        contents: prompt,
        config: apiConfig,
      });
      const data = JSON.parse(response.text?.trim() || '{}') as {
        pinyin?: string;
        hanViet?: string;
        meaning?: string;
      };
      return {
        pinyin: (data.pinyin || '').trim(),
        hanViet: (data.hanViet || '').trim(),
        meaning: (data.meaning || 'Lỗi').trim(),
      };
    } catch {
      // Thử model tiếp theo
    }
  }
  return { pinyin: '', hanViet: '', meaning: 'Lỗi' };
};

const alignTextWithAIServer = async (
  rawLines: string[],
  pastedText: string,
  forceFastAlign = false
): Promise<string[]> => {
  if (!pastedText.trim()) return new Array(rawLines.length).fill('');

  const tLines = pastedText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l);
  const rLinesWithIndices = rawLines.map((l, i) => ({ text: l.trim(), index: i }));
  const validRLines = rLinesWithIndices.filter((l) => l.text);

  if (tLines.length > 0 && validRLines.length > 0 && (tLines.length === validRLines.length || forceFastAlign)) {
    const result = new Array(rawLines.length).fill('');
    let tIdx = 0;
    validRLines.forEach((rLine) => {
      if (tIdx < tLines.length) {
        result[rLine.index] = tLines[tIdx++];
      }
    });
    return result;
  }

  const rawText = rawLines.map((l, i) => `[L${i + 1}] ${l}`).join('\n');
  const prompt = `Bạn là một chuyên gia đối chiếu văn bản. Nhiệm vụ của bạn là gióng hàng (align) bản dịch được cung cấp sao cho khớp chính xác với từng dòng của bản gốc (raw text). Bản dịch có thể bị dính dòng, gộp dòng hoặc thừa thiếu xuống dòng so với bản gốc.

RAW TEXT (Bản gốc, đã được đánh số dòng):
${rawText}

TRANSLATION (Bản dịch cần gióng hàng):
${pastedText}

Hãy trả về một danh sách các chuỗi, trong đó mỗi chuỗi tương ứng với nội dung bản dịch của một dòng gốc. Nếu một dòng gốc không có nội dung dịch tương ứng hoặc là dòng trống, hãy để chuỗi rỗng "". Bắt buộc phải trả về mảng có độ dài CHÍNH XÁC bằng ${rawLines.length}. Đừng bỏ sót bất kỳ dòng nào.`;

  const schema = {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: `Mảng chứa ${rawLines.length} chuỗi, mỗi chuỗi là bản dịch tương ứng của dòng gốc.`,
  };

  let lastError: unknown = null;
  const maxRetriesPerModel = 2;
  const activeAlignModels = FALLBACK_MODELS.filter((m) => !disabledModelsForSession.has(m));
  const modelsToTry = activeAlignModels.length > 0 ? activeAlignModels : [...FALLBACK_MODELS];

  for (const modelId of modelsToTry) {
    let retries = 0;
    while (retries <= maxRetriesPerModel) {
      try {
        await waitForQuota();
        const apiConfig: Record<string, unknown> = {
          responseMimeType: 'application/json',
          responseSchema: schema,
        };
        if (!modelId.startsWith('gemini-4-')) {
          apiConfig.temperature = 0.1;
        }
        const response = await getAiClient().models.generateContent({
          model: modelId,
          contents: prompt,
          config: apiConfig,
        });

        let result: string[] = JSON.parse(response.text?.trim() || '[]');
        if (result.length > rawLines.length) {
          result = result.slice(0, rawLines.length);
        } else if (result.length < rawLines.length) {
          result = [...result, ...new Array(rawLines.length - result.length).fill('')];
        }

        console.log(`Aligned text successfully using model: ${modelId}`);
        return result;
      } catch (err: unknown) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err || '');
        if (message.includes('404') || message.includes('NOT_FOUND') || message.includes('is not found') || message.includes('limit: 0')) {
          disabledModelsForSession.add(modelId);
          break;
        }
        if (
          message.includes('429') ||
          message.includes('Resource has been exhausted') ||
          message.includes('RESOURCE_EXHAUSTED')
        ) {
          const parsedWait = parseRetryDelayMs(message) ?? 5000;
          console.warn(
            `[alignTextWithAI] Quota exceeded on ${modelId} (Lần ${retries + 1}/${maxRetriesPerModel + 1}). Thử lại sau ${Math.ceil(parsedWait / 1000)}s...`
          );
          await new Promise((r) => setTimeout(r, Math.min(parsedWait, 15000)));
          retries++;
          continue;
        }
        console.warn(`[alignTextWithAI] Lỗi model ${modelId}: ${message}. Chuyển model...`);
        break;
      }
    }
  }

  console.error('AI Alignment failed on all models, falling back to empty strings', lastError);
  return new Array(rawLines.length).fill('');
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/gemini/translate', requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        text?: unknown;
        customDictionary?: unknown;
        characters?: unknown;
        relationships?: unknown;
      };

      if (typeof body.text !== 'string' || !body.text.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập văn bản.' });
        return;
      }

      const customDictionary = Array.isArray(body.customDictionary) ? (body.customDictionary as CustomTerm[]) : [];
      const characters = Array.isArray(body.characters) ? (body.characters as Character[]) : [];
      const relationships = Array.isArray(body.relationships) ? (body.relationships as Relationship[]) : [];

      const result = await translateTextServer(body.text, customDictionary, characters, relationships);
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Đã xảy ra lỗi khi gọi AI.';
      console.error('[/api/gemini/translate] Error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/quick-lookup', requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { term?: unknown };
      if (typeof body.term !== 'string' || !body.term.trim()) {
        res.status(400).json({ error: 'Thiếu từ cần tra cứu.' });
        return;
      }

      const result = await quickLookupServer(body.term.slice(0, 150));
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi tra cứu AI.';
      console.error('[/api/gemini/quick-lookup] Error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/align', requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        rawLines?: unknown;
        pastedText?: unknown;
        forceFastAlign?: unknown;
      };

      if (!Array.isArray(body.rawLines) || typeof body.pastedText !== 'string') {
        res.status(400).json({ error: 'Dữ liệu gióng hàng không hợp lệ.' });
        return;
      }

      const rawLines = body.rawLines.map((line) => (typeof line === 'string' ? line : String(line ?? '')));
      const aligned = await alignTextWithAIServer(rawLines, body.pastedText, Boolean(body.forceFastAlign));
      res.json({ lines: aligned });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi gióng hàng AI.';
      console.error('[/api/gemini/align] Error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });

    // Vite 6 vẫn phục vụ /@vite/client tự mở WebSocket ngay cả khi hmr: false;
    // cung cấp bản /@vite/client không mở WebSocket để tránh lỗi WebSocket closed without opened trên preview.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (typeof document === "undefined") return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  if (!queryToInject) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
const BaseHTMLElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};
export class ErrorOverlay extends BaseHTMLElement {}
`);
    });

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (/^\/(server\.ts|\.env(\..*)?|[^/]+\.py|test[^/]*\.js|get_old_novels\.js)$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
