  useEffect(() => {
    const checkStoredReferral = () => {
      try {
        const queryCode = new URLSearchParams(window.location.search).get('ref');
        if (queryCode && queryCode.trim()) {
          setHasActiveReferral(true);
          return;
        }
        const localCode = localStorage.getItem('3arboon_ref_code');
        const localExpiry = Number(localStorage.getItem('3arboon_ref_exp') || 0);
        if (localCode && localCode.trim() && localExpiry > Date.now()) {
          setHasActiveReferral(true);
          return;
        }
        // مسح أي كود منتهي الصلاحية
        localStorage.removeItem('3arboon_ref_code');
        localStorage.removeItem('3arboon_ref_exp');
        localStorage.removeItem('3arboon_ref');
        sessionStorage.removeItem('3arboon_ref_code');
        setHasActiveReferral(false);
      } catch {
        setHasActiveReferral(false);
      }
    };
    checkStoredReferral();
    const timeoutId = window.setTimeout(checkStoredReferral, 50);
    return () => window.clearTimeout(timeoutId);
  }, []);
