import React from 'react';
import { HomeIcon, CatSilhouetteIcon, StoreIcon, BrainIcon, BookIcon, UsersIcon, AdminIcon } from '../hooks/Icons';

type Page = 'home' | 'album' | 'shop' | 'games' | 'phrases' | 'community' | 'admin';

interface MobileMenuProps {
  activePage: Page;
  onNavigate: (page: Page) => void;
  isAdmin: boolean;
}

const NavItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  onClick: () => void;
}> = ({ icon, label, isActive, onClick }) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center justify-center w-full h-full transition-colors ${isActive ? 'text-[var(--c-primary)]' : 'text-liver/60 hover:text-liver'}`}
  >
    <div className="w-7 h-7">{icon}</div>
    <span className="text-xs font-bold">{label}</span>
  </button>
);

const MobileMenu: React.FC<MobileMenuProps> = ({ activePage, onNavigate, isAdmin }) => {
  const navItems = [
    { page: 'home', label: 'Home', icon: <HomeIcon /> },
    { page: 'album', label: 'Álbum', icon: <CatSilhouetteIcon /> },
    { page: 'games', label: 'Juegos', icon: <BrainIcon /> },
    { page: 'community', label: 'Comunidad', icon: <UsersIcon /> },
    ...(isAdmin ? [{ page: 'admin' as Page, label: 'Admin', icon: <AdminIcon /> }] : [])
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-20 bg-seasalt border-t-4 border-liver z-40">
      <div className="flex justify-around items-center h-full">
        {navItems.map(item => (
          <NavItem
            key={item.page}
            icon={item.icon}
            label={item.label}
            isActive={activePage === item.page}
            onClick={() => onNavigate(item.page as Page)}
          />
        ))}
      </div>
    </nav>
  );
};

export default MobileMenu;
