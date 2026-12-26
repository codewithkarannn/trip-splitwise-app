import {Component, computed, effect, inject, input, output, signal} from '@angular/core';
import {Expense} from '../../models/expense';
import {AppUser} from '../../models/app-user';
import {UpiService} from '../../services/upi-service';
import {Check, Copy, Download, LucideAngularModule, QrCode, Smartphone, X} from 'lucide-angular';

@Component({
  selector: 'app-upi-payment',
  imports: [LucideAngularModule],
  templateUrl: './upi-payment.html',
  styleUrl: './upi-payment.css',
})
export class UpiPayment {
  expense = input.required<Expense>();
  payer = input.required<AppUser>();
  debtorUid = input<string | undefined>(undefined);

  paidConfirmed = output<Expense>();
  cancelled = output<void>();

  copied = signal(false);
  platform = signal<'android' | 'ios' | 'desktop'>('desktop');
  qrDataUrl = signal<string | null>(null);
  qrLoading = signal(false);
  qrError = signal(false);
  showQrOnMobile = signal(false);

  upiApps = [
    {
      name: 'Google Pay',
      color: '#4285F4',
      letter: 'G',
      icon: 'https://upload.wikimedia.org/wikipedia/commons/f/f2/Google_Pay_Logo.svg',
      scheme: 'gpay://upi/pay'
    },
    {
      name: 'PhonePe',
      color: '#5f259f',
      letter: 'Pe',
      icon: 'https://upload.wikimedia.org/wikipedia/commons/7/71/PhonePe_Logo.svg',
      scheme: 'phonepe://pay'
    },
    {
      name: 'Paytm',
      color: '#00BAF2',
      letter: 'Pt',
      icon: 'https://upload.wikimedia.org/wikipedia/commons/4/42/Paytm_logo.png',
      scheme: 'paytmmp://pay'
    },
    {
      name: 'BHIM',
      color: '#004C8F',
      letter: 'B',
      icon: 'https://upload.wikimedia.org/wikipedia/commons/6/6f/UPI_logo.svg',
      scheme: 'bhim://pay'
    }
  ];

  protected readonly Smartphone = Smartphone;
  protected readonly X = X;
  protected readonly Check = Check;
  protected readonly Copy = Copy;
  protected readonly QrCode = QrCode;
  protected readonly Download = Download;

  private upiService = inject(UpiService);

  details = computed(() =>
    this.upiService.buildPaymentDetails(this.expense(), this.payer(), this.debtorUid())
  );

  hasUpiId = computed(() => !!this.payer()?.upiId);

  shouldShowQr = computed(
    () => this.hasUpiId() && (this.platform() === 'desktop' || this.showQrOnMobile())
  );

  constructor() {
    if (this.upiService.isAndroid()) {
      this.platform.set('android');
    } else if (this.upiService.isIos()) {
      this.platform.set('ios');
    } else {
      this.platform.set('desktop');
    }

    effect(() => {
      const show = this.shouldShowQr();
      const details = this.details();
      if (!show || !details.upiId) {
        this.qrDataUrl.set(null);
        this.qrError.set(false);
        return;
      }

      const uri = this.upiService.buildUpiUri(details);
      let cancelled = false;
      this.qrLoading.set(true);
      this.qrError.set(false);

      this.upiService.generateQrDataUrl(uri)
        .then(dataUrl => {
          if (!cancelled) {
            this.qrDataUrl.set(dataUrl);
            this.qrLoading.set(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            this.qrDataUrl.set(null);
            this.qrError.set(true);
            this.qrLoading.set(false);
          }
        });

      return () => {
        cancelled = true;
      };
    });
  }

  pay() {
    if (!this.hasUpiId()) return;
    this.upiService.openAndroidUpi(this.details());
    setTimeout(() => this.confirmDialog(), 3000);
  }

  openUpiApp(app: { name: string; scheme: string }) {
    const url = this.upiService.buildUpiUri(this.details(), app.scheme);
    window.location.href = url;

    setTimeout(() => {
      alert(`If ${app.name} did not open, try another app or copy the UPI ID.`);
    }, 2500);
  }

  copyUpiId() {
    navigator.clipboard.writeText(this.payer().upiId ?? '').then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  downloadQr() {
    const dataUrl = this.qrDataUrl();
    if (!dataUrl) return;
    const link = document.createElement('a');
    const safeTitle = (this.expense().title || 'upi-payment')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = dataUrl;
    link.download = `${safeTitle || 'upi-payment'}-qr.png`;
    link.click();
  }

  confirmPayment() {
    this.paidConfirmed.emit(this.expense());
  }

  cancel() {
    this.cancelled.emit();
  }

  private confirmDialog() {
    const done = confirm('Did you complete the UPI payment?');
    if (done) this.paidConfirmed.emit(this.expense());
  }
}
