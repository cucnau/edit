import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreService';

export const ADMIN_APPROVER_EMAIL = 'cucnau01@gmail.com';

export type AccessApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface AccessApprovalRecord {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  status: AccessApprovalStatus;
  requestedAt?: Timestamp | number | null;
  updatedAt?: Timestamp | number | null;
  reviewedBy?: string;
  note?: string;
}

export const isAdminEmail = (email?: string | null): boolean => {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_APPROVER_EMAIL);
};

export const isVerifiedAdminUser = (user?: User | null): boolean => {
  return Boolean(user && user.emailVerified && isAdminEmail(user.email));
};

const toMillis = (val: unknown): number => {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
};

export const ensureAndSubscribeMyAccess = (
  user: User,
  onUpdate: (state: { status: AccessApprovalStatus; record: AccessApprovalRecord | null }) => void,
  onError?: (error: Error) => void
): Unsubscribe => {
  const path = `accessApprovals/${user.uid}`;
  const docRef = doc(db, 'accessApprovals', user.uid);
  let creating = false;
  let createAttempted = false;

  return onSnapshot(
    docRef,
    async (snap) => {
      if (!snap.exists()) {
        onUpdate({ status: 'pending', record: null });
        if (!creating && !createAttempted) {
          creating = true;
          createAttempted = true;
          try {
            const payload: Record<string, unknown> = {
              uid: user.uid,
              email: (user.email || '').trim().toLowerCase().slice(0, 254),
              status: 'pending',
              requestedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            const cleanDisplayName = (user.displayName || '').trim().slice(0, 120);
            if (cleanDisplayName) {
              payload.displayName = cleanDisplayName;
            }
            const cleanPhotoUrl = (user.photoURL || '').trim().slice(0, 500);
            if (cleanPhotoUrl) {
              payload.photoURL = cleanPhotoUrl;
            }
            await setDoc(docRef, payload);
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.CREATE, path);
            } catch (wrappedErr) {
              if (onError && wrappedErr instanceof Error) {
                onError(wrappedErr);
              }
            }
          } finally {
            creating = false;
          }
        }
        return;
      }

      const data = snap.data() as Partial<AccessApprovalRecord>;
      const status: AccessApprovalStatus =
        data.status === 'approved' || data.status === 'rejected' ? data.status : 'pending';

      onUpdate({
        status,
        record: {
          uid: data.uid || snap.id,
          email: data.email || user.email || '',
          displayName: data.displayName || '',
          photoURL: data.photoURL || '',
          status,
          requestedAt: data.requestedAt ?? null,
          updatedAt: data.updatedAt ?? null,
          reviewedBy: data.reviewedBy,
          note: data.note,
        },
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrappedErr) {
        if (onError && wrappedErr instanceof Error) {
          onError(wrappedErr);
        }
      }
    }
  );
};

export const subscribeAllAccessRequests = (
  onUpdate: (items: AccessApprovalRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe => {
  const currentUser = auth.currentUser;
  if (!isVerifiedAdminUser(currentUser)) {
    return () => {};
  }

  const path = 'accessApprovals';
  const collRef = collection(db, path);
  const statusWeight: Record<AccessApprovalStatus, number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
  };

  return onSnapshot(
    collRef,
    (snapshot) => {
      const records: AccessApprovalRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<AccessApprovalRecord>;
        const status: AccessApprovalStatus =
          data.status === 'approved' || data.status === 'rejected' ? data.status : 'pending';
        records.push({
          uid: data.uid || docSnap.id,
          email: data.email || '',
          displayName: data.displayName || '',
          photoURL: data.photoURL || '',
          status,
          requestedAt: data.requestedAt ?? null,
          updatedAt: data.updatedAt ?? null,
          reviewedBy: data.reviewedBy,
          note: data.note,
        });
      });

      records.sort((a, b) => {
        const weightDiff = statusWeight[a.status] - statusWeight[b.status];
        if (weightDiff !== 0) return weightDiff;
        const tsB = Math.max(toMillis(b.updatedAt), toMillis(b.requestedAt));
        const tsA = Math.max(toMillis(a.updatedAt), toMillis(a.requestedAt));
        return tsB - tsA;
      });

      onUpdate(records);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrappedErr) {
        if (onError && wrappedErr instanceof Error) {
          onError(wrappedErr);
        }
      }
    }
  );
};

export const updateUserAccessStatus = async (
  targetUid: string,
  status: AccessApprovalStatus,
  note?: string
): Promise<void> => {
  const currentUser = auth.currentUser;
  if (!isVerifiedAdminUser(currentUser)) {
    throw new Error('Chỉ tài khoản quản trị cucnau01@gmail.com mới có quyền duyệt truy cập.');
  }
  const cleanUid = targetUid.trim();
  if (!cleanUid) throw new Error('Thiếu UID tài khoản.');

  const path = `accessApprovals/${cleanUid}`;
  const updatePayload: Record<string, unknown> = {
    status,
    reviewedBy: ADMIN_APPROVER_EMAIL,
    updatedAt: serverTimestamp(),
  };
  if (note !== undefined) {
    updatePayload.note = note.trim().slice(0, 300);
  }

  try {
    await updateDoc(doc(db, 'accessApprovals', cleanUid), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
};

export const deleteUserAccessRequest = async (targetUid: string): Promise<void> => {
  const currentUser = auth.currentUser;
  if (!isVerifiedAdminUser(currentUser)) {
    throw new Error('Chỉ tài khoản quản trị cucnau01@gmail.com mới có quyền xóa yêu cầu.');
  }
  const cleanUid = targetUid.trim();
  if (!cleanUid) throw new Error('Thiếu UID tài khoản.');

  const path = `accessApprovals/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'accessApprovals', cleanUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
};
