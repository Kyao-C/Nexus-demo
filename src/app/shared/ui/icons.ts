import type { IconNode } from 'lucide';
import {
  Activity, Anchor, Archive, ArchiveRestore, ArrowDown, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, ArrowUpRight, Ban, BadgeCheck, Banknote,
  Bell, Boxes, Briefcase, Building, Building2, Calendar, CalendarClock, Camera, ChartColumn, ChartLine, ChartPie, Check, CheckCheck, ChevronDown, ChevronLeft,
  ChevronRight, ChevronUp, ChevronsLeft, ChevronsRight, Circle, CircleAlert, CircleCheck, CircleDollarSign, CircleDot, CircleHelp, CircleX, ClipboardCheck,
  ClipboardList, Clock, Code, Coins, Compass, Container, Contact, Copy, Cpu, CreditCard, Crosshair, Database, Download, Ellipsis, EllipsisVertical, Eye, EyeOff,
  FileCheck, FilePlus, FileSearch, FileSpreadsheet, FileText, FileWarning, Filter, Fingerprint, Flag, Flame, FlaskConical, Folder, FolderOpen, Fuel, Gauge, GitBranch,
  Globe, GraduationCap, Hammer, Handshake, Headset, HeartPulse, History, House, Hourglass, Image, Inbox, Info, Key, Landmark, Languages, Layers, LayoutDashboard,
  LayoutGrid, Lightbulb, Link, List, ListChecks, ListFilter, Loader, Locate, Lock, LockOpen, LogOut, Mail, Map as MapIcon, MapPin, Maximize2, Menu, MessageCircle, MessageSquare,
  Mic, Minus, Moon, Navigation, Newspaper, Package, PackageCheck, PackagePlus, PackageSearch, Palette, PanelLeftClose, PanelLeftOpen, Paperclip, Pause, PenLine,
  Pencil, Percent, Phone, Pin, Plane, Play, Plug, Plus, Printer, Quote, Radar, Receipt, RefreshCw, Rocket, RotateCcw, Route, Save, Scale, Scan, ScanLine, ScanText,
  Search, Send, Settings, Share2, Shield, ShieldAlert, ShieldCheck, Ship, ShoppingCart, SlidersHorizontal, Smartphone, Sparkles, Square, SquareCheck, Star, Sun,
  Table, Tag, Tags, Target, Thermometer, Timer, Train, Trash2, TrendingDown, TrendingUp, TriangleAlert, Truck, Undo2, Upload, User, UserCheck, UserCog, UserPlus,
  Users, UsersRound, Wallet, Warehouse, Webhook, WandSparkles, Wrench, X, Zap, Siren, PiggyBank, Unlink2,
} from 'lucide';

const SET: Record<string, IconNode> = {
  Activity, Anchor, Archive, ArchiveRestore, ArrowDown, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, ArrowUpRight, Ban, BadgeCheck, Banknote,
  Bell, Boxes, Briefcase, Building, Building2, Calendar, CalendarClock, Camera, ChartColumn, ChartLine, ChartPie, Check, CheckCheck, ChevronDown, ChevronLeft,
  ChevronRight, ChevronUp, ChevronsLeft, ChevronsRight, Circle, CircleAlert, CircleCheck, CircleDollarSign, CircleDot, CircleHelp, CircleX, ClipboardCheck,
  ClipboardList, Clock, Code, Coins, Compass, Container, Contact, Copy, Cpu, CreditCard, Crosshair, Database, Download, Ellipsis, EllipsisVertical, Eye, EyeOff,
  FileCheck, FilePlus, FileSearch, FileSpreadsheet, FileText, FileWarning, Filter, Fingerprint, Flag, Flame, FlaskConical, Folder, FolderOpen, Fuel, Gauge, GitBranch,
  Globe, GraduationCap, Hammer, Handshake, Headset, HeartPulse, History, House, Hourglass, Image, Inbox, Info, Key, Landmark, Languages, Layers, LayoutDashboard,
  LayoutGrid, Lightbulb, Link, List, ListChecks, ListFilter, Loader, Locate, Lock, LockOpen, LogOut, Mail, Map: MapIcon, MapPin, Maximize2, Menu, MessageCircle, MessageSquare,
  Mic, Minus, Moon, Navigation, Newspaper, Package, PackageCheck, PackagePlus, PackageSearch, Palette, PanelLeftClose, PanelLeftOpen, Paperclip, Pause, PenLine,
  Pencil, Percent, Phone, Pin, Plane, Play, Plug, Plus, Printer, Quote, Radar, Receipt, RefreshCw, Rocket, RotateCcw, Route, Save, Scale, Scan, ScanLine, ScanText,
  Search, Send, Settings, Share2, Shield, ShieldAlert, ShieldCheck, Ship, ShoppingCart, SlidersHorizontal, Smartphone, Sparkles, Square, SquareCheck, Star, Sun,
  Table, Tag, Tags, Target, Thermometer, Timer, Train, Trash2, TrendingDown, TrendingUp, TriangleAlert, Truck, Undo2, Upload, User, UserCheck, UserCog, UserPlus,
  Users, UsersRound, Wallet, Warehouse, Webhook, WandSparkles, Wrench, X, Zap, Siren, PiggyBank, Unlink2,
};

const kebab = (name: string): string => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** Registre des icônes disponibles (clés en kebab-case : `layout-dashboard`, `chart-column`, `trash2`…). */
export const ICONS: Record<string, IconNode> = Object.fromEntries(Object.entries(SET).map(([key, node]) => [kebab(key), node]));

const cache = new Map<string, string>();

/** Génère le balisage SVG (inline) d'une icône — utilisé par <nx-icon> et par les marqueurs de carte. */
export function iconSvg(name: string, size = 18, stroke = 1.75): string {
  const key = `${name}|${size}|${stroke}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const node = ICONS[name] ?? ICONS['circle'];
  const body = node
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  cache.set(key, svg);
  return svg;
}
