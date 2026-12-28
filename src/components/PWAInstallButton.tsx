import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types';
import { getCopy } from '../lib/i18n';

export const PWAInstallButton: React.FC<{ lang: Language; variant?: 'primary' | 'subtle' }> = ({
  lang,
  variant = 'subtle',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = getCopy(lang);

  if (isInstalled) return null;

  const btnClasses =
    variant === 'primary'
      ? 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-[#E1E8F0] bg-white text-[#0A1E3D] text-xs font-semibold hover:bg-[#EAF0F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={btnClasses}>
        <Download className="w-4 h-4" />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={btnClasses}>
          <Download className="w-4 h-4" />
          <span>{t.installApp}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4">
            <div className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">{t.iosInstallTitle}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
                  aria-label={t.closeBtn}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#475569]">{t.iosInstallSteps}</p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] transition-colors cursor-pointer"
              >
                {t.closeBtn}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const t = getCopy(lang);
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#0A1E3D] text-white px-4 py-2.5 text-xs font-medium shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#EAB308]" />
      <span>{t.offlineBanner}</span>
    </div>
  );
};
