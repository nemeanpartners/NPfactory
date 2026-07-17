import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pause, Sparkles, Users, Heart } from 'lucide-react';

export const Welcome = () => {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();

  const handleNext = () => {
    if (step < 3) {
      setStep(step + 1);
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#FCFDFE] flex flex-col items-center px-6 py-6 relative font-sans w-full overflow-hidden">
      
      <div className="flex-1 w-full max-w-sm mx-auto flex flex-col relative h-full">
        
        {step === 0 && <WelcomeStep />}
        {step === 1 && <PauseStep />}
        {step === 2 && <ChooseWordsStep />}
        {step === 3 && <ConnectStep />}

      </div>

      <div className="w-full max-w-sm mx-auto flex flex-col items-center z-20 bg-[#FCFDFE] pb-2">
        {/* Pagination Dots */}
        <div className="flex items-center gap-[10px] my-6">
          {[0, 1, 2, 3].map((i) => (
            <div 
              key={i} 
              className={`w-[8px] h-[8px] rounded-full transition-colors cursor-pointer ${step === i ? 'bg-[#0A122A]' : 'bg-[#D0D6E0]'}`} 
              onClick={() => setStep(i)}
            />
          ))}
        </div>
        
        <button
          onClick={handleNext}
          className="w-full flex items-center justify-center bg-[#0A122A] hover:bg-slate-900 text-white py-[18px] rounded-[24px] font-bold text-[17px] tracking-wide transition-all shadow-lg active:scale-[0.98]"
        >
          {step === 0 ? "Get Started" : step === 3 ? "Log In" : "Next"}
        </button>
      </div>

    </div>
  );
};

const WelcomeStep = () => (
  <div className="flex-1 flex flex-col items-center justify-center w-full animate-in fade-in slide-in-from-right-4 duration-500">
    <div className="text-center mt-4">
      <h2 className="text-[22px] font-extrabold text-slate-800 tracking-tight">
        Welcome to
      </h2>
      <h1 className="text-[44px] font-extrabold text-[#0A122A] leading-[1.1] tracking-tight mt-1">
        Clickd<span className="text-blue-600">In</span>
      </h1>
      <p className="text-[17px] text-slate-600 font-medium text-center mt-4 leading-relaxed max-w-[280px] mx-auto">
        The app for more considered, thoughtful communication.
      </p>
    </div>

    {/* 3D CSS Bubbles */}
    <div className="relative w-[300px] h-[280px] mt-12 flex-shrink-0 z-10 flex">
      {/* Purple Bubble */}
      <div 
        className="absolute bottom-8 right-2 w-[165px] h-[115px] bg-gradient-to-br from-[#a68aff] via-[#8c67ff] to-[#7148f5] rounded-[32px] rounded-br-sm shadow-2xl flex items-center justify-center transition-transform hover:scale-100 duration-500"
        style={{ boxShadow: 'inset -4px -4px 12px rgba(0,0,0,0.15), inset 4px 4px 12px rgba(255,255,255,0.4), 0 16px 32px -8px rgba(113,72,245,0.4)' }}
      >
        <div className="absolute -bottom-5 right-0 w-8 h-8 bg-gradient-to-br from-[#8c67ff] to-[#7148f5]" style={{ clipPath: 'polygon(100% 0, 0 0, 100% 100%)' }}></div>
        <div className="absolute top-0 left-0 right-0 h-1/2 bg-white/10 rounded-[32px] rounded-br-sm rounded-b-none pointer-events-none" style={{ clipPath: 'polygon(0 0, 100% 0, 100% 60%, 0 20%)' }}></div>
        
        <div className="flex gap-[12px] pb-[10px]">
          <div className="w-[15px] h-[15px] bg-[#FFFFFF] rounded-full shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.15),_0_2px_4px_rgba(0,0,0,0.1)]"></div>
          <div className="w-[15px] h-[15px] bg-[#FFFFFF] rounded-full shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.15),_0_2px_4px_rgba(0,0,0,0.1)]"></div>
          <div className="w-[15px] h-[15px] bg-[#FFFFFF] rounded-full shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.15),_0_2px_4px_rgba(0,0,0,0.1)]"></div>
        </div>
      </div>

      {/* Blue Bubble */}
      <div 
        className="absolute top-8 left-0 w-[215px] h-[145px] bg-gradient-to-br from-[#4da0ff] via-[#3582f6] to-[#125bef] rounded-[38px] rounded-bl-sm shadow-2xl flex items-center justify-center transition-transform hover:-translate-y-1 duration-500 delay-100 z-10"
        style={{ boxShadow: 'inset -5px -5px 15px rgba(0,0,0,0.2), inset 5px 5px 15px rgba(255,255,255,0.4), 0 24px 40px -12px rgba(18,91,239,0.5)' }}
      >
        <div className="absolute -bottom-6 left-0 w-8 h-8 bg-gradient-to-br from-[#3582f6] to-[#125bef]" style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}></div>
        <div className="absolute top-0 left-0 right-0 h-[60%] bg-white/20 rounded-[38px] rounded-bl-sm rounded-b-none pointer-events-none" style={{ clipPath: 'polygon(0 0, 100% 0, 100% 40%, 0 80%)' }}></div>
        
        <div className="flex gap-[16px] pb-[10px]">
          <div className="w-[18px] h-[18px] bg-white rounded-full shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.2),_0_2px_6px_rgba(0,0,0,0.2)]"></div>
          <div className="w-[18px] h-[18px] bg-white rounded-full shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.2),_0_2px_6px_rgba(0,0,0,0.2)]"></div>
          <div className="w-[18px] h-[18px] bg-white rounded-full shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.2),_0_2px_6px_rgba(0,0,0,0.2)]"></div>
        </div>
      </div>
    </div>
  </div>
);

const PauseStep = () => (
  <div className="flex-1 flex flex-col justify-start w-full animate-in fade-in slide-in-from-right-4 duration-500 pt-8">
    <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center mb-6 text-white shadow-lg shadow-blue-600/30">
      <Pause className="w-5 h-5 fill-current" />
    </div>
    <h1 className="text-[36px] font-extrabold text-[#0A122A] leading-[1.1] tracking-tight mb-4">
      Pause with<br/>intention
    </h1>
    <p className="text-[18px] text-slate-600 font-medium leading-relaxed max-w-[280px]">
      Take a moment to think before you send.
    </p>

    <div className="mt-auto relative flex-1 w-[120%] -ml-[10%] min-h-[300px] flex flex-col items-center justify-end bg-gradient-to-t from-blue-50/50 to-transparent">
       <div className="relative z-10 w-[240px] mb-8">
          <div className="absolute -inset-8 bg-blue-400/10 rounded-full blur-2xl animate-pulse"></div>
          
          {/* Hold to set ring */}
          <div className="w-48 h-48 mx-auto relative flex items-center justify-center">
            {/* outer ring */}
            <svg className="absolute inset-0 w-full h-full origin-center -rotate-90" viewBox="0 0 100 100">
               <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" className="text-blue-100" strokeWidth="2" />
               <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" className="text-blue-500" strokeWidth="4" strokeDasharray="301" strokeDashoffset="100" strokeLinecap="round" />
            </svg>
            <div className="w-36 h-36 bg-white rounded-full shadow-[0_10px_30px_-10px_rgba(59,130,246,0.3)] flex flex-col items-center justify-center text-blue-600 relative z-10 transition-transform hover:scale-100 duration-300">
               <Pause className="w-10 h-10 fill-current mb-1" />
               <span className="text-sm font-bold tracking-widest uppercase text-blue-400">Wait</span>
            </div>
          </div>
       </div>

       {/* Decorative blobs */}
       <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[300px] h-[150px] bg-blue-300/20 blur-3xl rounded-t-full"></div>
    </div>
  </div>
);

const ChooseWordsStep = () => (
  <div className="flex-1 flex flex-col justify-start w-full animate-in fade-in slide-in-from-right-4 duration-500 pt-8">
    <div className="w-12 h-12 bg-purple-500 rounded-full flex items-center justify-center mb-6 text-white shadow-lg shadow-purple-500/30">
      <Sparkles className="w-6 h-6" />
    </div>
    <h1 className="text-[36px] font-extrabold text-[#0A122A] leading-[1.1] tracking-tight mb-4 pr-4">
      Choose words that land well
    </h1>
    <p className="text-[18px] text-slate-600 font-medium leading-relaxed max-w-[280px]">
      We help you communicate with clarity and kindness.
    </p>

    <div className="mt-auto relative flex-1 w-[120%] -ml-[10%] min-h-[300px] flex items-center justify-center bg-gradient-to-t from-purple-50/50 to-transparent">
       <div className="relative z-10 w-full max-w-[300px] bg-white/80 backdrop-blur-xl border border-white/50 shadow-[0_20px_40px_-15px_rgba(147,51,234,0.15)] rounded-2xl p-2 pb-6">
          {/* Mock Browser/Window Header */}
          <div className="flex items-center gap-1.5 px-3 mb-4 mt-2">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
            <div className="flex-1 h-1.5 bg-slate-100 rounded-full ml-2"></div>
          </div>
          
          {/* UI Element */}
          <div className="relative mt-2 px-4 shadow-[0_10px_20px_-10px_rgba(0,0,0,0.05)] pb-2">
            <div className="bg-white border border-purple-100 shadow-sm p-5 rounded-2xl rounded-bl-sm relative z-20">
               <p className="text-slate-700 font-medium text-[15px] leading-relaxed relative z-10 w-full">
                 Here's a gentler way <br/> <strong className="font-bold border-b-[3px] border-purple-200 pb-[1px]">to say it.</strong>
               </p>
               <div className="absolute -bottom-2 -left-2 w-4 h-4 bg-white border-l border-b border-purple-100 transform -rotate-45"></div>
            </div>
            {/* Spark badge */}
            <div className="absolute -bottom-4 right-0 w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full border-4 border-white shadow-xl flex items-center justify-center z-30">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
          </div>
       </div>

       {/* Decorative blobs */}
       <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-purple-300/20 blur-3xl rounded-full"></div>
    </div>
  </div>
);

const ConnectStep = () => (
  <div className="flex-1 flex flex-col justify-start w-full animate-in fade-in slide-in-from-right-4 duration-500 pt-8">
    <div className="w-12 h-12 bg-emerald-500 rounded-full flex items-center justify-center mb-6 text-white shadow-lg shadow-emerald-500/30">
      <Users className="w-6 h-6" />
    </div>
    <h1 className="text-[36px] font-extrabold text-[#0A122A] leading-[1.1] tracking-tight mb-4 pr-10">
      Deepen your connections
    </h1>
    <p className="text-[18px] text-slate-600 font-medium leading-relaxed max-w-[280px]">
      Enjoy meaningful conversations with those who matter most.
    </p>

    <div className="mt-auto relative flex-1 w-[120%] -ml-[10%] min-h-[300px] flex items-center justify-center bg-gradient-to-t from-emerald-50/50 to-transparent">
       <div className="relative z-10 w-full max-w-[280px] h-[200px] flex items-center justify-center">
          
          {/* Mock Avatars */}
          <div className="absolute top-4 left-4 w-[72px] h-[72px] rounded-full border-4 border-white shadow-xl bg-gradient-to-br from-rose-400 to-orange-400 z-10 animate-in zoom-in duration-500 delay-100 flex items-center justify-center overflow-hidden">
             <div className="w-full h-full opacity-80 bg-[url('https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&q=80')] bg-cover bg-center"></div>
          </div>
          <div className="absolute top-10 -right-2 w-[68px] h-[68px] rounded-full border-4 border-white shadow-xl bg-gradient-to-br from-blue-400 to-indigo-400 z-10 animate-in zoom-in duration-500 delay-200 flex items-center justify-center overflow-hidden">
             <div className="w-full h-full opacity-80 bg-[url('https://images.unsplash.com/photo-1006794778202-cad84cf45f1d?w=100&q=80')] bg-cover bg-center"></div>
          </div>
          <div className="absolute -bottom-2 left-10 w-[64px] h-[64px] rounded-full border-4 border-white shadow-xl bg-gradient-to-br from-purple-400 to-pink-400 z-10 animate-in zoom-in duration-500 delay-300 flex items-center justify-center overflow-hidden">
             <div className="w-full h-full opacity-80 bg-[url('https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=100&q=80')] bg-cover bg-center"></div>
          </div>
          
          <div className="w-[104px] h-[104px] bg-white rounded-[28px] shadow-2xl flex items-center justify-center relative z-20 transition-transform hover:scale-100 duration-300">
             <div className="w-14 h-14 bg-[#d0f6e3] text-[#1c8c5c] rounded-2xl flex items-center justify-center">
                <Heart className="w-[26px] h-[26px] fill-current" />
             </div>
          </div>
       </div>

       {/* Decorative blobs */}
       <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-emerald-300/20 blur-3xl rounded-full"></div>
    </div>
  </div>
);
