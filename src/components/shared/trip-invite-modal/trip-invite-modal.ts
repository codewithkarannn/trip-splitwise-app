import {Component, computed, effect, inject, input, output, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {
  Check,
  Copy,
  LucideAngularModule,
  RotateCcw,
  Share2,
  UserPlus,
  X,
} from 'lucide-angular';
import {Trip} from '../../../models/trip';
import {
  buildDefaultInviteMessage,
  ShareSummaryService,
} from '../../../services/share-summary-service';

type InvitePresetId = 'friendly' | 'short' | 'action';

@Component({
  selector: 'app-trip-invite-modal',
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './trip-invite-modal.html',
})
export class TripInviteModal {
  trip = input.required<Trip>();
  inviterName = input<string | null>(null);
  closed = output<void>();

  private shareSummaryService = inject(ShareSummaryService);

  customMessage = signal('');
  activePreset = signal<InvitePresetId>('friendly');
  includeDate = signal(true);
  includeJoinLink = signal(true);
  copied = signal(false);

  readonly presets: {id: InvitePresetId; label: string}[] = [
    {id: 'friendly', label: 'Friendly'},
    {id: 'short', label: 'Short'},
    {id: 'action', label: 'Action'},
  ];

  protected readonly UserPlus = UserPlus;
  protected readonly Share2 = Share2;
  protected readonly Copy = Copy;
  protected readonly Check = Check;
  protected readonly RotateCcw = RotateCcw;
  protected readonly X = X;

  readonly canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  inviteText = computed(() =>
    this.shareSummaryService.buildInviteMessage({
      trip: this.trip(),
      inviterName: this.inviterName(),
      customMessage: this.customMessage(),
      includeDate: this.includeDate(),
      includeJoinLink: this.includeJoinLink(),
    })
  );

  whatsAppUrl = computed(() =>
    this.shareSummaryService.buildShareUrl(this.inviteText())
  );

  private lastInitializedTripKey = '';

  constructor() {
    effect(() => {
      const trip = this.trip();
      const key = `${trip.id ?? ''}:${trip.shareCode ?? ''}`;
      if (key !== this.lastInitializedTripKey) {
        this.lastInitializedTripKey = key;
        this.applyPreset('friendly');
        this.copied.set(false);
      }
    });
  }

  applyPreset(preset: InvitePresetId) {
    this.activePreset.set(preset);
    const name = this.trip().name || 'our trip';
    const host = this.inviterName();

    if (preset === 'short') {
      this.customMessage.set(`Join *${name}* on Trip Splitwise!`);
    } else if (preset === 'action') {
      this.customMessage.set(
        `Please join *${name}* on Trip Splitwise and add your expenses & UPI ID so settling up is easy.`
      );
    } else {
      this.customMessage.set(buildDefaultInviteMessage(name, host));
    }
  }

  onCustomMessageChange(value: string) {
    this.customMessage.set(value);
  }

  copyMessage() {
    navigator.clipboard.writeText(this.inviteText()).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  async nativeShare() {
    if (!this.canNativeShare) return;
    try {
      await navigator.share({
        title: `Join ${this.trip().name || 'Trip'}`,
        text: this.inviteText(),
      });
    } catch {
      // User dismissed share sheet — safe to ignore
    }
  }

  close() {
    this.closed.emit();
  }
}
