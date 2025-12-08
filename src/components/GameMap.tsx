'use client';

import { Map, Marker } from '@vis.gl/react-google-maps';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAccount } from 'wagmi';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import FaucetMineModal from './FaucetMineModal';
import { isWithinRadius } from '@/lib/distance';
import { showToast } from '@/lib/toast';
import avatarImg from '../../assets/default_avatar.png';
import monadCoin from '../../assets/monad.png';
import chog from '../../assets/chog.png';
import moyaki from '../../assets/moyaki.png';
import molandak from '../../assets/molandak.png';
import mouch from '../../assets/mouch.png';
import salmonad from '../../assets/salmonad.png';

const mapStyles = [
  { elementType: 'geometry', stylers: [{ color: '#F9F6EE' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#F9F6EE' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#000000' }] },
  {
    featureType: 'administrative.locality',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#000000' }],
  },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#836EF9' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#836EF9' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#000000' }] }, // Keep street names
  {
    featureType: 'road.highway',
    elementType: 'geometry',
    stylers: [{ color: '#836EF9' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#000000' }], // Keep highway names
  },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#FFD54F' }] },
  // Hide all POI markers (businesses, attractions, etc.)
  {
    featureType: 'poi',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.business',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.attraction',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.park',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.place_of_worship',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.school',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.sports_complex',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  // Hide transit markers
  {
    featureType: 'transit',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'transit.station',
    elementType: 'all',
    stylers: [{ visibility: 'off' }],
  },
  // Keep labels for areas/neighborhoods but hide markers
  {
    featureType: 'administrative',
    elementType: 'labels',
    stylers: [{ visibility: 'on' }],
  },
  {
    featureType: 'administrative',
    elementType: 'geometry.stroke',
    stylers: [{ visibility: 'off' }],
  },
];

const FAUCET_ICON_RENDER_SIZE = 28;

// Avatar assets mapping
const AVATAR_MAP: Record<string, string> = {
  default: (avatarImg as unknown as { src: string }).src,
  chog: (chog as unknown as { src: string }).src,
  moyaki: (moyaki as unknown as { src: string }).src,
  molandak: (molandak as unknown as { src: string }).src,
  mouch: (mouch as unknown as { src: string }).src,
  salmonad: (salmonad as unknown as { src: string }).src,
};

// Selected avatar helpers
function getSelectedAvatarId(): string {
  if (typeof window === 'undefined') return 'default';
  return localStorage.getItem('monShop.selected') || 'default';
}

const PLAYER_ICON_RENDER_SIZE = 32; // match previous default marker size

interface Faucet {
  id: string;
  name: string;
  lat: number;
  lng: number;
  remaining_coins: number;
  total_coins: number;
  is_active: boolean;
}

export default function GameMap() {
  const { address, isConnected } = useAccount();
  const queryClient = useQueryClient();
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [hasCentered, setHasCentered] = useState(false);
  const [selectedFaucet, setSelectedFaucet] = useState<Faucet | null>(null);
  const [isMineModalOpen, setIsMineModalOpen] = useState(false);
  const [avatarId, setAvatarId] = useState<string>(getSelectedAvatarId());

  // Build a sized icon once Google Maps is available
  const playerMarkerIcon = useMemo(() => {
    const currentSrc = AVATAR_MAP[avatarId] || AVATAR_MAP['default'];
    if (typeof window === 'undefined' || !(window as any).google) return currentSrc;
    return {
      url: currentSrc,
      size: new window.google.maps.Size(PLAYER_ICON_RENDER_SIZE, PLAYER_ICON_RENDER_SIZE),
      scaledSize: new window.google.maps.Size(PLAYER_ICON_RENDER_SIZE, PLAYER_ICON_RENDER_SIZE),
      anchor: new window.google.maps.Point(
        PLAYER_ICON_RENDER_SIZE / 2,
        PLAYER_ICON_RENDER_SIZE / 2
      ),
    } as google.maps.Icon;
  }, [map, avatarId]);

  // Faucet icon (Monad coin) sized for clarity
  const faucetMarkerIcon = useMemo(() => {
    const src = (monadCoin as unknown as { src: string }).src;
    if (typeof window === 'undefined' || !(window as any).google) return src;
    return {
      url: src,
      size: new window.google.maps.Size(FAUCET_ICON_RENDER_SIZE, FAUCET_ICON_RENDER_SIZE),
      scaledSize: new window.google.maps.Size(FAUCET_ICON_RENDER_SIZE, FAUCET_ICON_RENDER_SIZE),
      anchor: new window.google.maps.Point(
        FAUCET_ICON_RENDER_SIZE / 2,
        FAUCET_ICON_RENDER_SIZE / 2
      ),
    } as google.maps.Icon;
  }, [map]);

  // Listen for avatar changes from ShopModal via storage events
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'monShop.selected') {
        setAvatarId(getSelectedAvatarId());
      }
    };
    window.addEventListener('storage', handleStorage);
    // Also poll once on mount in case it was set earlier
    setAvatarId(getSelectedAvatarId());
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);
  // Fetch active faucets from Supabase
  const { data: faucetsData } = useQuery<{ faucets: Faucet[] }>({
    queryKey: ['faucets', userLocation?.lat, userLocation?.lng],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (userLocation) {
        params.append('lat', userLocation.lat.toString());
        params.append('lng', userLocation.lng.toString());
        params.append('radius', '10'); // 10km radius
      }

      const response = await fetch(`/api/game/faucets?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch faucets');
      }
      return response.json();
    },
    enabled: true,
    refetchInterval: 5000, // Refresh every 5 seconds for real-time updates
  });

  const faucets = faucetsData?.faucets || [];

  // Get user location immediately on load
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      console.log('Geolocation not supported');
      return;
    }

    const options: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000,
    };

    // Request location immediately
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setUserLocation({ lat: latitude, lng: longitude });
      },
      (error) => {
        console.error('Geolocation error:', error);
      },
      options
    );

    // Then watch for updates
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setUserLocation({ lat: latitude, lng: longitude });
      },
      (error) => {
        console.error('Geolocation error:', error);
      },
      options
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Center map on user location when it first becomes available
  useEffect(() => {
    if (map && userLocation && !hasCentered) {
      // Center once when location is first received, then let user interact freely
      map.setCenter({ lat: userLocation.lat, lng: userLocation.lng });
      map.setZoom(18); // More zoomed in for better visibility of nearby faucets
      setHasCentered(true);
    }
  }, [map, userLocation, hasCentered]);

  // Handle faucet click - open mining modal
  const handleFaucetClick = useCallback(
    (faucet: Faucet) => {
      if (!address || !isConnected) {
        alert('Please connect your wallet first');
        return;
      }

      if (!userLocation) {
        alert('Location not available. Please enable location permissions.');
        return;
      }

      // Check if user is within mining radius (50 meters)
      const MINING_RADIUS_METERS = 50;
      const withinRadius = isWithinRadius(
        userLocation.lat,
        userLocation.lng,
        faucet.lat,
        faucet.lng,
        MINING_RADIUS_METERS
      );

      if (!withinRadius) {
        showToast(`You're too far from this faucet. You need to be within ${MINING_RADIUS_METERS} meters.`, 'error');
        return;
      }

      // Open mining modal
      setSelectedFaucet(faucet);
      setIsMineModalOpen(true);
    },
    [address, isConnected, userLocation]
  );

  // Handle successful mining
  const handleMineSuccess = useCallback(() => {
    // Refresh data after successful mine
    if (address) {
      queryClient.invalidateQueries({ queryKey: ['faucets'] });
      queryClient.invalidateQueries({ queryKey: ['userData', address] });
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    }
  }, [address, queryClient]);

  // Use defaultCenter - update when location is available
  const mapCenter = userLocation || { lat: 12.9716, lng: 77.5946 };

  return (
    <Map
      key={userLocation ? `${userLocation.lat}-${userLocation.lng}` : 'default'}
      style={{ width: '100vw', height: '100vh' }}
      defaultCenter={mapCenter}
      defaultZoom={userLocation ? 18 : 17}
      disableDefaultUI={true}
      styles={mapStyles}
      onLoad={(mapInstance) => {
        setMap(mapInstance);
        // Always center on user location when map loads (if available)
        if (userLocation) {
          mapInstance.setCenter({ lat: userLocation.lat, lng: userLocation.lng });
          mapInstance.setZoom(18); // More zoomed in for better visibility
          if (!hasCentered) {
            setHasCentered(true);
          }
        }
      }}
    >
      {/* Player marker */}
      {userLocation && (
        <Marker position={userLocation} icon={playerMarkerIcon} />
      )}

      {/* Faucet markers (coins) */}
      {faucets.map((faucet) => (
        <Marker
          key={faucet.id}
          position={{ lat: faucet.lat, lng: faucet.lng }}
          icon={faucetMarkerIcon}
          onClick={() => handleFaucetClick(faucet)}
          title={`${faucet.name} - ${faucet.remaining_coins}/${faucet.total_coins} coins remaining`}
        />
      ))}

      {/* Mining Modal */}
      <FaucetMineModal
        isOpen={isMineModalOpen}
        onClose={() => setIsMineModalOpen(false)}
        faucet={selectedFaucet}
        userLat={userLocation?.lat || null}
        userLng={userLocation?.lng || null}
        onMineSuccess={handleMineSuccess}
      />
    </Map>
  );
}

