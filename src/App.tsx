import { Component, ErrorInfo, ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  DoorOpen,
  Eye,
  EyeOff,
  Hand,
  Layers,
  LogOut,
  MapPin,
  Moon,
  RotateCcw,
  RotateCw,
  Sun,
  Sunrise,
  Sunset,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CAMPUS_LANDMARKS,
  CampusZone,
  COMPLEX_QUICK_ROOMS,
  OVERVIEW_CAMERA,
  ZONE_META,
} from './scene/campusData';
import {
  BuildingInteriorView,
  CameraFlyCommand,
  CameraZoomCommand,
  MapInteractionMode,
  SchoolSceneCanvas,
  WalkInCommand,
  WalkInStatus,
} from './scene/SchoolSceneCanvas';

const WALK_IN_STATUS_TEXT: Record<Exclude<WalkInStatus, 'idle'>, string> = {
  walking_to_door: 'นักเรียนกำลังเดินนำทางไปที่ประตูห้อง...',
  opening_door: 'นักเรียนกำลังเปิดประตูห้องเข้าไป...',
  entering: 'กำลังเดินผ่านประตูเข้าสู่ภายในห้อง...',
  inside: 'เข้ามาภายในห้องแล้ว · ลากเพื่อหมุนดู 360°',
};

const ZONE_ORDER: CampusZone[] = [
  'front',
  'center',
  'b1_rooms',
  'b2_rooms',
  'left',
  'right',
];

const B1_QUICK_ROOMS = [
  { id: 'b1_computer_1', label: 'คอมฯ 1' },
  { id: 'b1_computer_2', label: 'คอมฯ 2' },
  { id: 'b1_classroom', label: 'ห้องเรียน' },
  { id: 'b1_director', label: 'ห้อง ผอ.' },
  { id: 'b1_banburi', label: 'บานบุรี' },
] as const;

const B2_QUICK_ROOMS = [
  { id: 'b2_library', label: 'ห้องสมุด' },
  { id: 'b2_sci_lab', label: 'แลป 1' },
  { id: 'b2_sci_media', label: 'สื่อวิทย์ 2' },
  { id: 'b2_m3', label: 'ม.3' },
  { id: 'b2_m4', label: 'ม.4' },
  { id: 'b2_m5', label: 'ม.5' },
  { id: 'b2_m6', label: 'ม.6' },
  { id: 'b2_buddhism', label: 'พระพุทธฯ' },
] as const;

const TIME_PRESETS = [
  { label: 'เช้า', hour: 7.0, icon: Sunrise },
  { label: 'กลางวัน', hour: 11.5, icon: Sun },
  { label: 'เย็น', hour: 16.75, icon: Sunset },
  { label: 'กลางคืน', hour: 21.0, icon: Moon },
] as const;

function formatTimeDisplay(hour: number): { clock: string; period: string } {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const clock = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} น.`;

  let period = 'กลางคืน';
  if (hour >= 5.5 && hour < 9.0) period = 'ยามเช้า';
  else if (hour >= 9.0 && hour < 16.5) period = 'กลางวัน';
  else if (hour >= 16.5 && hour < 19.0) period = 'ยามเย็น';

  return { clock, period };
}

class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D scene error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-slate-900 text-white p-6">
          <div className="max-w-sm text-center space-y-3 rounded-xl border border-slate-700 bg-slate-800/90 p-5 shadow-lg">
            <h2 className="font-display text-lg font-semibold">
              เกิดข้อผิดพลาดในการแสดงผลแผนที่ 3 มิติ
            </h2>
            <p className="text-sm text-slate-300">
              กรุณากดโหลดหน้าแผนที่ใหม่เพื่อให้ระบบกลับมาทำงานตามปกติ
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              โหลดหน้าแผนที่ใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [timeOfDay, setTimeOfDay] = useState<number>(11.0);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string | null>(
    null,
  );
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [interactionMode, setInteractionMode] =
    useState<MapInteractionMode>('rotate');
  const [b1InteriorView, setB1InteriorView] =
    useState<BuildingInteriorView>('none');
  const [b2InteriorView, setB2InteriorView] =
    useState<BuildingInteriorView>('none');
  const [leftOpen, setLeftOpen] = useState<boolean>(true);
  const [rightOpen, setRightOpen] = useState<boolean>(true);
  const [cameraCommand, setCameraCommand] = useState<CameraFlyCommand>({
    cameraPos: OVERVIEW_CAMERA.cameraPos,
    targetPos: OVERVIEW_CAMERA.targetPos,
    nonce: 0,
  });
  const [zoomCommand, setZoomCommand] = useState<CameraZoomCommand>({
    factor: 1,
    nonce: 0,
  });
  const walkInNonceRef = useRef(0);
  const [walkInCommand, setWalkInCommand] = useState<WalkInCommand | null>(null);
  const [walkInStatus, setWalkInStatus] = useState<WalkInStatus>('idle');
  const [walkInRoomId, setWalkInRoomId] = useState<string | null>(null);

  const isNight = timeOfDay >= 18.2 || timeOfDay < 5.8;
  const isSchoolHours = timeOfDay >= 8.5 && timeOfDay <= 16.0;
  const { clock, period } = formatTimeDisplay(timeOfDay);

  const groupedLandmarks = useMemo(() => {
    return ZONE_ORDER.map((zone) => ({
      zone,
      meta: ZONE_META[zone],
      items: CAMPUS_LANDMARKS.filter((lm) => lm.zone === zone),
    }));
  }, []);

  const selectedLandmark = useMemo(
    () => CAMPUS_LANDMARKS.find((lm) => lm.id === selectedLandmarkId) ?? null,
    [selectedLandmarkId],
  );

  const isBuilding1Context =
    selectedLandmarkId === 'building_1' ||
    (selectedLandmarkId?.startsWith('b1_') ?? false);

  const isBuilding2Context =
    selectedLandmarkId === 'building_2' ||
    (selectedLandmarkId?.startsWith('b2_') ?? false);

  const handleWalkInStatusChange = useCallback(
    (status: WalkInStatus, roomId: string | null) => {
      setWalkInStatus(status);
      setWalkInRoomId(roomId);
    },
    [],
  );

  const handleSelectLandmark = useCallback((id: string) => {
    const found = CAMPUS_LANDMARKS.find((lm) => lm.id === id);
    if (!found) return;
    setSelectedLandmarkId(id);
    setB1InteriorView('none');
    setB2InteriorView('none');
    setRightOpen(false);

    if (found.enterable) {
      walkInNonceRef.current += 1;
      setWalkInCommand({ roomId: id, nonce: walkInNonceRef.current });
      return;
    }

    setWalkInCommand(null);
    setCameraCommand((prev) => ({
      cameraPos: found.cameraPos,
      targetPos: found.targetPos,
      nonce: prev.nonce + 1,
    }));
  }, []);

  const handleReenterRoom = useCallback((roomId: string) => {
    setSelectedLandmarkId(roomId);
    setB1InteriorView('none');
    setB2InteriorView('none');
    setRightOpen(false);
    walkInNonceRef.current += 1;
    setWalkInCommand({ roomId, nonce: walkInNonceRef.current });
  }, []);

  const handleStepOutside = useCallback(() => {
    if (!selectedLandmark) return;
    setWalkInCommand(null);
    setB1InteriorView('none');
    setB2InteriorView('none');
    const parent = selectedLandmark.parentGroupId
      ? CAMPUS_LANDMARKS.find((lm) => lm.id === selectedLandmark.parentGroupId)
      : undefined;
    if (parent) {
      setSelectedLandmarkId(parent.id);
      setCameraCommand((prev) => ({
        cameraPos: parent.cameraPos,
        targetPos: parent.targetPos,
        nonce: prev.nonce + 1,
      }));
    } else {
      setCameraCommand((prev) => ({
        cameraPos: selectedLandmark.cameraPos,
        targetPos: selectedLandmark.targetPos,
        nonce: prev.nonce + 1,
      }));
    }
  }, [selectedLandmark]);

  const handleChangeB1Floor = useCallback((view: BuildingInteriorView) => {
    setWalkInCommand(null);
    setB1InteriorView(view);
    setB2InteriorView('none');
    const b1 = CAMPUS_LANDMARKS.find((lm) => lm.id === 'building_1');
    if (!b1) return;
    if (view === 'none') {
      setSelectedLandmarkId('building_1');
      setCameraCommand((prev) => ({
        cameraPos: b1.cameraPos,
        targetPos: b1.targetPos,
        nonce: prev.nonce + 1,
      }));
    } else if (view === 'floor2') {
      setCameraCommand((prev) => ({
        cameraPos: [-5.4, 15.8, 17.5],
        targetPos: [-5.4, 4.8, 5.4],
        nonce: prev.nonce + 1,
      }));
    } else {
      setCameraCommand((prev) => ({
        cameraPos: [-5.4, 12.6, 17.5],
        targetPos: [-5.4, 1.5, 5.4],
        nonce: prev.nonce + 1,
      }));
    }
  }, []);

  const handleChangeB2Floor = useCallback((view: BuildingInteriorView) => {
    setWalkInCommand(null);
    setB2InteriorView(view);
    setB1InteriorView('none');
    const b2 = CAMPUS_LANDMARKS.find((lm) => lm.id === 'building_2');
    if (!b2) return;
    if (view === 'none') {
      setSelectedLandmarkId('building_2');
      setCameraCommand((prev) => ({
        cameraPos: b2.cameraPos,
        targetPos: b2.targetPos,
        nonce: prev.nonce + 1,
      }));
    } else if (view === 'floor2') {
      setCameraCommand((prev) => ({
        cameraPos: [-1.2, 15.2, -2.5],
        targetPos: [-1.2, 4.8, -14.0],
        nonce: prev.nonce + 1,
      }));
    } else {
      setCameraCommand((prev) => ({
        cameraPos: [-1.2, 12.4, -2.5],
        targetPos: [-1.2, 1.6, -14.0],
        nonce: prev.nonce + 1,
      }));
    }
  }, []);

  const handleOverview = useCallback(() => {
    setWalkInCommand(null);
    setSelectedLandmarkId(null);
    setB1InteriorView('none');
    setB2InteriorView('none');
    setCameraCommand((prev) => ({
      cameraPos: OVERVIEW_CAMERA.cameraPos,
      targetPos: OVERVIEW_CAMERA.targetPos,
      nonce: prev.nonce + 1,
    }));
  }, []);

  const handleZoom = useCallback((factor: number) => {
    setZoomCommand((prev) => ({
      factor,
      nonce: prev.nonce + 1,
    }));
  }, []);

  const surfaceClass = isNight
    ? 'bg-slate-900/95 text-slate-100 border-slate-700/90'
    : 'bg-white/95 text-slate-900 border-slate-200/90';

  const mutedTextClass = isNight ? 'text-slate-400' : 'text-slate-500';
  const dividerClass = isNight ? 'border-slate-800' : 'border-slate-200/80';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-sky-200">
      {/* Full-Screen Interactive 3D Map */}
      <CanvasErrorBoundary>
        <SchoolSceneCanvas
          timeOfDay={timeOfDay}
          selectedLandmarkId={selectedLandmarkId}
          showLabels={showLabels}
          interactionMode={interactionMode}
          b1InteriorView={b1InteriorView}
          b2InteriorView={b2InteriorView}
          cameraCommand={cameraCommand}
          zoomCommand={zoomCommand}
          walkInCommand={walkInCommand}
          onSelectLandmark={handleSelectLandmark}
          onWalkInStatusChange={handleWalkInStatusChange}
        />
      </CanvasErrorBoundary>

      {/* Top-Left Compact Header + Quick Actions */}
      <header
        className={`absolute top-4 left-4 z-30 flex items-center gap-3 px-4 py-2.5 rounded-xl border shadow-md transition-colors duration-200 ${surfaceClass}`}
      >
        <div className="flex items-center gap-2.5 pr-3 border-r border-slate-300/60 dark:border-slate-700">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-sky-600 text-white shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-display text-sm sm:text-base font-semibold leading-tight whitespace-nowrap">
              โรงเรียนสามบ่อวิทยา
            </h1>
            <p className={`text-xs leading-tight whitespace-nowrap ${mutedTextClass}`}>
              แผนที่โรงเรียน 3 มิติ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleOverview}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
              selectedLandmarkId === null
                ? 'bg-sky-600 text-white'
                : isNight
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ภาพรวม</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            title={showLabels ? 'ซ่อนป้ายชื่ออาคาร' : 'แสดงป้ายชื่ออาคาร'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
              isNight
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {showLabels ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {showLabels ? 'ซ่อนป้าย' : 'แสดงป้าย'}
            </span>
          </button>
        </div>
      </header>

      {/* Left Sidebar: Building Navigation Menu */}
      <aside className="absolute top-20 left-4 z-30 flex items-start gap-1.5 max-h-[calc(100vh-112px)]">
        {leftOpen ? (
          <nav
            aria-label="รายชื่ออาคารและสถานที่"
            className={`w-64 max-h-[calc(100vh-112px)] flex flex-col rounded-xl border shadow-md overflow-hidden transition-colors duration-200 ${surfaceClass}`}
          >
            <div
              className={`flex items-center justify-between px-3.5 py-2.5 border-b ${dividerClass}`}
            >
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="font-display text-sm font-semibold whitespace-nowrap">
                  สถานที่ในโรงเรียน
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLeftOpen(false)}
                aria-label="ย่อเมนูอาคาร"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isNight ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto campus-scroll p-2.5 space-y-3">
              {groupedLandmarks.map((group) => (
                <div key={group.zone}>
                  <div
                    className={`px-2 pb-1 text-xs font-semibold ${mutedTextClass}`}
                  >
                    {group.meta.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((lm) => {
                      const active = selectedLandmarkId === lm.id;
                      return (
                        <button
                          key={lm.id}
                          type="button"
                          onClick={() => handleSelectLandmark(lm.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                            active
                              ? 'bg-sky-600 text-white'
                              : isNight
                                ? 'text-slate-200 hover:bg-slate-800'
                                : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: active
                                ? '#ffffff'
                                : group.meta.dotColor,
                            }}
                          />
                          <span className="truncate flex-1">{lm.shortName}</span>
                          {lm.enterable && (
                            <DoorOpen
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-white/90' : 'text-emerald-600'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </nav>
        ) : (
          <button
            type="button"
            onClick={() => setLeftOpen(true)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border shadow-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${surfaceClass}`}
          >
            <MapPin className="w-4 h-4 text-sky-600" />
            <span>รายชื่ออาคาร</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </aside>

      {/* Right Control Panel: Day / Night Time Slider */}
      <aside className="absolute top-4 right-4 z-30 flex items-start">
        {rightOpen ? (
          <div
            className={`w-72 rounded-xl border shadow-md p-3.5 space-y-3 transition-colors duration-200 ${surfaceClass}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isNight ? (
                  <Moon className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span className="font-display text-sm font-semibold whitespace-nowrap">
                  เวลา กลางวัน / กลางคืน
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRightOpen(false)}
                aria-label="ย่อแถบปรับเวลา"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isNight ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-baseline justify-between">
              <span className="font-display text-xl font-semibold tabular-nums">
                {clock}
              </span>
              <span className={`text-xs font-medium ${mutedTextClass}`}>
                {period} · {isNight ? 'เปิดไฟอาคาร' : 'แสงธรรมชาติ'}
              </span>
            </div>

            <div>
              <input
                type="range"
                aria-label="ปรับเวลา กลางวัน และ กลางคืน"
                min={0}
                max={23.9}
                step={0.1}
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
                style={{
                  background:
                    'linear-gradient(90deg, #0f172a 0%, #1e3a8a 20%, #f59e0b 28%, #38bdf8 48%, #f97316 74%, #1e293b 86%, #0f172a 100%)',
                }}
                className="w-full time-slider"
              />
              <div
                className={`flex justify-between text-[11px] tabular-nums mt-1 ${mutedTextClass}`}
              >
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>24:00</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {TIME_PRESETS.map((preset) => {
                const Icon = preset.icon;
                const isClose = Math.abs(timeOfDay - preset.hour) < 1.1;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setTimeOfDay(preset.hour)}
                    className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                      isClose
                        ? 'bg-sky-600 text-white'
                        : isNight
                          ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              className={`pt-2 border-t text-[11px] space-y-1 ${
                isNight ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-600'
              }`}
            >
              <button
                type="button"
                onClick={() => setTimeOfDay(8.0)}
                className={`w-full flex items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors cursor-pointer ${
                  isNight ? 'hover:bg-slate-800/80' : 'hover:bg-slate-100'
                }`}
              >
                <span>เข้าแถวเสาธง (07:50–08:30)</span>
                <span
                  className={`font-medium whitespace-nowrap ${
                    timeOfDay >= 7 + 50 / 60 && timeOfDay <= 8.5
                      ? 'text-rose-600'
                      : mutedTextClass
                  }`}
                >
                  {timeOfDay >= 7 + 50 / 60 && timeOfDay <= 8.5
                    ? '140 คน + ครู 10'
                    : 'ดู 08:00'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTimeOfDay(7.2)}
                className={`w-full flex items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors cursor-pointer ${
                  isNight ? 'hover:bg-slate-800/80' : 'hover:bg-slate-100'
                }`}
              >
                <span>เดินในโรงเรียน (07:00–16:00)</span>
                <span
                  className={`font-medium whitespace-nowrap ${
                    timeOfDay >= 7.0 && timeOfDay <= 16.0
                      ? 'text-emerald-600'
                      : mutedTextClass
                  }`}
                >
                  {timeOfDay >= 7.0 && timeOfDay <= 16.0 ? 'กำลังเดิน' : 'พัก'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTimeOfDay(10.0)}
                className={`w-full flex items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors cursor-pointer ${
                  isNight ? 'hover:bg-slate-800/80' : 'hover:bg-slate-100'
                }`}
              >
                <span>เรียนในห้อง (08:30–16:00)</span>
                <span
                  className={`font-medium whitespace-nowrap ${
                    timeOfDay >= 8.5 && timeOfDay <= 16.0
                      ? 'text-sky-600'
                      : mutedTextClass
                  }`}
                >
                  {timeOfDay >= 8.5 && timeOfDay <= 16.0 ? 'มีเรียน' : 'เลิกเรียน'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTimeOfDay(16.5)}
                className={`w-full flex items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors cursor-pointer ${
                  isNight ? 'hover:bg-slate-800/80' : 'hover:bg-slate-100'
                }`}
              >
                <span>ร้านยำหน้าวัดสามบ่อ</span>
                <span
                  className={`font-medium whitespace-nowrap ${
                    (timeOfDay >= 6.5 && timeOfDay <= 8.5) ||
                    (timeOfDay >= 16.0 && timeOfDay <= 17.0)
                      ? 'text-amber-600'
                      : mutedTextClass
                  }`}
                >
                  {(timeOfDay >= 6.5 && timeOfDay <= 8.5) ||
                  (timeOfDay >= 16.0 && timeOfDay <= 17.0)
                    ? 'เปิดขาย (3 ร้าน)'
                    : 'ปิดร้าน'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setRightOpen(true)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border shadow-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${surfaceClass}`}
          >
            {isNight ? (
              <Moon className="w-4 h-4 text-amber-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <span className="tabular-nums">{clock}</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
      </aside>

      {/* Bottom-Right Camera Controls: Drag/Rotate Toggle + Zoom */}
      <div
        role="toolbar"
        aria-label="เครื่องมือควบคุมมุมมองแผนที่"
        className={`absolute bottom-4 right-4 z-30 flex items-center gap-1.5 p-1.5 rounded-xl border shadow-md transition-colors duration-200 ${surfaceClass}`}
      >
        <button
          type="button"
          onClick={() => setInteractionMode('rotate')}
          aria-pressed={interactionMode === 'rotate'}
          title="โหมดหมุนมุมมอง 360 องศา"
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
            interactionMode === 'rotate'
              ? 'bg-sky-600 text-white shadow-xs'
              : isNight
                ? 'text-slate-300 hover:bg-slate-800'
                : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>หมุน 360°</span>
        </button>

        <button
          type="button"
          onClick={() => setInteractionMode('pan')}
          aria-pressed={interactionMode === 'pan'}
          title="ปุ่มลากสำหรับเลื่อนตำแหน่งแผนที่"
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
            interactionMode === 'pan'
              ? 'bg-sky-600 text-white shadow-xs'
              : isNight
                ? 'text-slate-300 hover:bg-slate-800'
                : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Hand className="w-3.5 h-3.5" />
          <span>ลากแผนที่</span>
        </button>

        <div className={`w-px h-5 mx-0.5 ${isNight ? 'bg-slate-700' : 'bg-slate-200'}`} />

        <button
          type="button"
          onClick={() => handleZoom(0.78)}
          aria-label="ซูมเข้า"
          title="ซูมเข้า"
          className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500 ${
            isNight
              ? 'text-slate-200 hover:bg-slate-800'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => handleZoom(1.28)}
          aria-label="ซูมออก"
          title="ซูมออก"
          className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500 ${
            isNight
              ? 'text-slate-200 hover:bg-slate-800'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ZoomOut className="w-4 h-4" />
        </button>
      </div>

      {/* Right-Side Selected Landmark / Room Detail Card (leaves center 3D view clear) */}
      {selectedLandmark ? (
        <aside
          aria-label="รายละเอียดสถานที่และห้อง"
          className={`absolute right-4 z-30 w-[min(328px,88vw)] rounded-xl border shadow-lg p-3.5 overflow-y-auto campus-scroll transition-colors duration-200 ${
            rightOpen
              ? 'bottom-[4.75rem] max-h-[max(180px,calc(100vh-28.5rem))]'
              : 'top-16 max-h-[calc(100vh-8.75rem)]'
          } ${surfaceClass}`}
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className={`text-[11px] font-medium ${mutedTextClass}`}>
                {selectedLandmark.zoneLabel}
              </div>
              <h2 className="font-display text-base font-semibold leading-snug">
                {selectedLandmark.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setWalkInCommand(null);
                setSelectedLandmarkId(null);
                setB1InteriorView('none');
                setB2InteriorView('none');
              }}
              aria-label="ปิดรายละเอียด"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                isNight ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p
            className={`mt-2 text-xs sm:text-sm leading-relaxed ${
              isNight ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            {selectedLandmark.description}
          </p>

          {selectedLandmark.enterable && (
            <div className={`mt-3 pt-3 border-t space-y-2.5 ${dividerClass}`}>
              <div
                className={`flex items-center gap-2 text-xs font-medium px-2.5 py-2 rounded-lg border ${
                  isNight
                    ? 'bg-emerald-950/50 border-emerald-800/70 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <DoorOpen className="w-4 h-4 shrink-0" />
                <span>
                  {walkInRoomId === selectedLandmark.id && walkInStatus !== 'idle'
                    ? WALK_IN_STATUS_TEXT[walkInStatus]
                    : 'กดปุ่มด้านล่างเพื่อให้นักเรียนเดินไปเปิดประตูนำเข้าชมห้อง'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleReenterRoom(selectedLandmark.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <DoorOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>เปิดประตูนำเข้าห้องอีกครั้ง</span>
                </button>
                <button
                  type="button"
                  onClick={handleStepOutside}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    isNight
                      ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>ออกมานอกประตู</span>
                </button>
              </div>
            </div>
          )}

          {COMPLEX_QUICK_ROOMS[selectedLandmark.id] && (
            <div className={`mt-3 pt-3 border-t space-y-2 ${dividerClass}`}>
              <div className="flex items-center gap-1.5">
                <DoorOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-xs font-semibold whitespace-nowrap">
                  เปิดประตูเข้าชมห้องย่อย
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {COMPLEX_QUICK_ROOMS[selectedLandmark.id].map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleSelectLandmark(room.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isNight
                        ? 'bg-emerald-900/60 text-emerald-200 hover:bg-emerald-800/80 border border-emerald-700/60'
                        : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                    }`}
                  >
                    <DoorOpen className="w-3 h-3 shrink-0" />
                    <span>{room.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(isBuilding1Context || isBuilding2Context) && (
            <div className={`mt-3 pt-3 border-t space-y-2.5 ${dividerClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {isBuilding1Context ? 'มุมมองภายในอาคาร 1' : 'มุมมองภายในอาคาร 2'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: 'none', label: 'ภายนอก' },
                      { key: 'floor2', label: 'เปิดชั้น 2' },
                      { key: 'floor1', label: 'เปิดชั้น 1' },
                    ] as const
                  ).map((opt) => {
                    const activeView = isBuilding1Context
                      ? b1InteriorView === opt.key
                      : b2InteriorView === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          isBuilding1Context
                            ? handleChangeB1Floor(opt.key)
                            : handleChangeB2Floor(opt.key)
                        }
                        className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          activeView
                            ? 'bg-sky-600 text-white'
                            : isNight
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(isBuilding1Context ? B1_QUICK_ROOMS : B2_QUICK_ROOMS).map(
                  (room) => {
                    const activeRoom = selectedLandmarkId === room.id;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => handleSelectLandmark(room.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          activeRoom
                            ? 'bg-emerald-600 text-white'
                            : isNight
                              ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Building2 className="w-3 h-3 shrink-0" />
                        <span>{room.label}</span>
                      </button>
                    );
                  },
                )}
              </div>

              <div
                className={`flex items-center gap-1.5 text-[11px] font-medium ${
                  isSchoolHours
                    ? isNight
                      ? 'text-emerald-400'
                      : 'text-emerald-700'
                    : mutedTextClass
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isSchoolHours
                    ? '08:30–16:00 น. · ขณะนี้อยู่ในเวลาเรียน มีคุณครูและนักเรียนในห้อง'
                    : 'นอกเวลาเรียน (08:30–16:00 น.) · ห้องเรียนไม่มีผู้เรียน'}
                </span>
              </div>
            </div>
          )}

          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleOverview}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                isNight
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>กลับภาพรวมโรงเรียน</span>
            </button>
          </div>
        </aside>
      ) : (
        <div
          className={`pointer-events-none hidden xl:block absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-lg border text-xs whitespace-nowrap shadow-sm ${surfaceClass}`}
        >
          {interactionMode === 'pan'
            ? 'โหมดลาก: ลากเพื่อเลื่อนดูแผนที่ · สลับเป็นหมุน 360° หรือคลิกป้ายอาคารเพื่อสำรวจ'
            : 'โหมดหมุน 360°: ลากเพื่อหมุนดูรอบโรงเรียน · เลื่อนเมาส์เพื่อซูม · คลิกป้ายอาคารเพื่อสำรวจ'}
        </div>
      )}
    </div>
  );
}
