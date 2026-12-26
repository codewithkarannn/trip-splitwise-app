import {inject, Injectable} from '@angular/core';
import {deleteField, Firestore} from '@angular/fire/firestore';
import {doc, updateDoc} from 'firebase/firestore';
import * as QRCode from 'qrcode';
import {Expense} from '../models/expense';
import {AppUser} from '../models/app-user';
import {UpiPaymentDetails} from '../models/upi-payment-details';
import {getMemberShare} from '../utils/expense-split';

@Injectable({
  providedIn: 'root',
})
export class UpiService {
  private fireStore = inject(Firestore);

  isAndroid(): boolean {
    return /android/i.test(navigator.userAgent);
  }

  isIos(): boolean {
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  }

  buildPaymentDetails(expense: Expense, payer: AppUser, debtorUid?: string): UpiPaymentDetails {
    const rawAmount = debtorUid
      ? getMemberShare(expense, debtorUid)
      : (expense.members?.length ? expense.amount / expense.members.length : 0);

    const amount = rawAmount.toFixed(2);
    const note = `${expense.title} - Trip share`;
    return {
      payerName: payer.name ?? 'Payee',
      upiId: payer.upiId ?? '',
      amount,
      note,
    };
  }

  buildUpiUri(details: UpiPaymentDetails, scheme = 'upi://pay'): string {
    const pa = details.upiId.trim();
    const pn = encodeURIComponent(details.payerName);
    const tn = encodeURIComponent(details.note);
    return `${scheme}?pa=${pa}&pn=${pn}&am=${details.amount}&cu=INR&tn=${tn}`;
  }

  async generateQrDataUrl(upiUri: string): Promise<string> {
    return QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
  }

  openAndroidUpi(details: UpiPaymentDetails): boolean {
    if (!details.upiId) return false;
    window.location.href = this.buildUpiUri(details);
    return true;
  }

  async saveUpiId(uid: string, upiId: string): Promise<void> {
    const ref = doc(this.fireStore, `users/${uid}`);
    await updateDoc(ref, {upiId: upiId.trim().toLowerCase()});
  }

  validateUpiId(upiId: string): boolean {
    return /^[\w.\-]{3,}@[a-zA-Z]{3,}$/.test(upiId.trim());
  }

  async removeUpiId(uid: string) {
    const ref = doc(this.fireStore, `users/${uid}`);
    await updateDoc(ref, {upiId: deleteField()});
  }
}
