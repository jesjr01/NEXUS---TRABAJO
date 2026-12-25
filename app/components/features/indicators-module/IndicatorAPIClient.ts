'use client';



export const IndicatorAPIClient = {
  scan: async (indicatorIds: string[]) => {
    // Esto se podría conectar a un endpoint de scan si existiera.
    // Mantenemos el mock para scan temporalmente o lo dejamos igual.
    return new Promise((resolve) => {
      setTimeout(() => {
        const rawSignals = indicatorIds.map(id => ({
          id,
          type: ['trend', 'momentum', 'volatility', 'volume'][Math.floor(Math.random() * 4)] as any,
          value: (Math.random() * 2) - 1,
          weight: 0.5 + Math.random() * 0.5,
        }));

        resolve({
          timestamp: new Date().toISOString(),
          rawSignals,
        });
      }, 1500);
    });
  },
  
  getIndicators: async () => {
    try {
      const res = await fetch('/api/models/indicators');
      const json = await res.json();
      if (json.success) {
        return json.data;
      }
      return [];
    } catch (error) {
      console.error('Error fetching indicators:', error);
      return [];
    }
  }
};
