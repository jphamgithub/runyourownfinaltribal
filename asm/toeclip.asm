; TOENAIL CLIPPER, raw x86-64 Linux assembly (NASM syntax).
; No libc, no linker libraries, no imports: only direct `syscall` instructions.
;
;   build:  nasm -f elf64 toeclip.asm -o toeclip.o && ld -o toeclip toeclip.o
;   run:    ./toeclip          (SPACE or ENTER = snap the clipper, Q = quit)
;
; The clipper slides up and down over the nail. Snap past the toe tip (the row where the free
; edge starts) to cut. Snap above it and you cut the skin. Clippings land in the bin (+5), on the
; floor, or on the sleeping dog. Three cuts to the skin or three cross-dog moments end the game.

bits 64
default rel

%define SYS_read      0
%define SYS_write     1
%define SYS_ioctl     16
%define SYS_nanosleep 35
%define SYS_exit      60
%define TCGETS        0x5401
%define TCSETS        0x5402
%define TIP           7               ; first row past the end of the toe
%define ROWS          16

section .data
sHome:      db 27,"[H",0
sClear:     db 27,"[2J",27,"[?25l",0
sShow:      db 27,"[?25h",27,"[0m",10,0
sEol:       db 27,"[K",13,10,0

lnFoot:     db "      |                  |      ",0
lnNailTop:  db "      |    .--------.    |      ",0
lnNail:     db "      |    |########|    |      ",0
lnTip:      db "       \___|########|___/       ",0
lnEdge:     db "           [########]           ",0
lnBlank:    db "                                ",0
lnBlade:    db "  <<=====(O)============(O)=>>  ",0
lnFloor:    db "==[BIN]=======================",13,10,0

sDogZ:      db "   (-.-) zZ",0
sDogMad:    db "   (>.<) GRR!",0

sTitle:     db "TOENAIL CLIPPER   space/enter = SNAP   q = quit",0
sScore:     db "Score ",0
sToe:       db "   Toe ",0
sFing:      db "   Fingers ",0
sDog:       db "   Dog patience ",0

mWelcome:   db "Snap just past the toe. Not in it.",0
mEmpty:     db " ",0
mOuch:      db "OUCH! You cut the quick.",0
mWhiff:     db "Whiff. Nothing there to cut.",0
mSnip:      db "Snip!",0
mClose:     db "Close shave!",0
mPerfect:   db "PERFECT! Toe done. Next toe...",0
mBin:       db "  The clipping lands in the bin! +5",0
mFloor:     db "  The clipping hits the floor.",0
mDog:       db "  A clipping hit the dog. Grr.",0
mOverFing:  db "Out of fingers. GAME OVER. Space = again, q = quit",0
mOverDog:   db "The dog woke up. GAME OVER. Space = again, q = quit",0

nap:        dq 0, 28000000                ; 28 ms per frame

section .bss
orig:       resb 36
raw:        resb 36
keybuf:     resb 4
outbuf:     resb 4096
seed:       resd 1
by:         resd 1                         ; blade row
dir:        resd 1
oh:         resd 1                         ; rows of nail overhanging the toe
score:      resd 1
lives:      resd 1
patience:   resd 1
level:      resd 1
over:       resd 1
frame:      resd 1
speed:      resd 1                         ; frames per blade step (lower = faster)
dogz:       resd 1
msgA:       resq 1
msgB:       resq 1

section .text
global _start

;---------------------------------------------------------------- helpers
puts:                                      ; copy zero-terminated string rsi -> [rdi++]
.l: lodsb
    test al, al
    jz .d
    stosb
    jmp .l
.d: ret

putnum:                                    ; append unsigned eax in decimal at [rdi]
    push rbx
    push rcx
    push rdx
    mov ebx, 10
    xor ecx, ecx
.a: xor edx, edx
    div ebx
    push rdx
    inc ecx
    test eax, eax
    jnz .a
.b: pop rax
    add al, '0'
    stosb
    loop .b
    pop rdx
    pop rcx
    pop rbx
    ret

rand:                                      ; xorshift32 -> eax
    mov eax, [seed]
    mov edx, eax
    shl edx, 13
    xor eax, edx
    mov edx, eax
    shr edx, 17
    xor eax, edx
    mov edx, eax
    shl edx, 5
    xor eax, edx
    mov [seed], eax
    ret

randmod:                                   ; eax = random in [0, ecx)
    call rand
    xor edx, edx
    div ecx
    mov eax, edx
    ret

flush:                                     ; write outbuf .. rdi to stdout
    lea rsi, [outbuf]
    mov rdx, rdi
    sub rdx, rsi
    mov edi, 1
    mov eax, SYS_write
    syscall
    ret

;---------------------------------------------------------------- game rules
newtoe:
    mov eax, [level]
    cmp eax, 3
    jbe .ok
    mov eax, 3
.ok: add eax, 2
    mov [oh], eax
    mov ecx, 3
    call randmod
    add [oh], eax                          ; overhang is 2..7 rows
    mov dword [by], TIP-2
    mov dword [dir], 1
    mov eax, 8
    sub eax, [level]
    cmp eax, 2
    jge .s
    mov eax, 2
.s: mov [speed], eax
    ret

init:
    mov dword [score], 0
    mov dword [lives], 3
    mov dword [patience], 3
    mov dword [level], 1
    mov dword [over], 0
    mov dword [dogz], 0
    lea rax, [mWelcome]
    mov [msgA], rax
    lea rax, [mEmpty]
    mov [msgB], rax
    call newtoe
    ret

snap:
    cmp dword [over], 0
    je .play
    call init
    ret
.play:
    mov eax, [by]
    sub eax, TIP                           ; eax = rel: how far past the toe tip the blade is
    jl .ouch
    cmp eax, [oh]
    jge .whiff
    mov ebx, eax                           ; ebx = rel, a real cut
    mov ecx, 8
    sub ecx, ebx
    sub ecx, ebx                           ; closer cut, more points: 8 - 2*rel, at least 1
    cmp ecx, 1
    jge .g
    mov ecx, 1
.g: add [score], ecx
    mov [oh], ebx
    lea rax, [mEmpty]
    mov [msgB], rax
    mov ecx, 4
    call randmod                           ; where did the clipping go?
    cmp eax, 2
    jb .bin
    je .dog
    lea rax, [mFloor]
    mov [msgB], rax
    jmp .after
.bin:
    add dword [score], 5
    lea rax, [mBin]
    mov [msgB], rax
    jmp .after
.dog:
    mov dword [dogz], 40
    lea rax, [mDog]
    mov [msgB], rax
    dec dword [patience]
    jnz .after
    mov dword [over], 1
    lea rax, [mOverDog]
    mov [msgA], rax
    ret
.after:
    test ebx, ebx
    jnz .partial
    mov eax, [level]                       ; nail gone: bonus 10 + 3*level, next toe
    lea eax, [rax*2 + rax + 10]
    add [score], eax
    inc dword [level]
    call newtoe
    lea rax, [mPerfect]
    mov [msgA], rax
    ret
.partial:
    lea rax, [mSnip]
    cmp ebx, 1
    jg .set
    lea rax, [mClose]
.set:
    mov [msgA], rax
    ret
.whiff:
    lea rax, [mWhiff]
    mov [msgA], rax
    lea rax, [mEmpty]
    mov [msgB], rax
    ret
.ouch:
    lea rax, [mOuch]
    mov [msgA], rax
    lea rax, [mEmpty]
    mov [msgB], rax
    dec dword [lives]
    jnz .done
    mov dword [over], 1
    lea rax, [mOverFing]
    mov [msgA], rax
.done:
    ret

step:                                      ; one frame of game time
    inc dword [frame]
    cmp dword [dogz], 0
    jle .nodog
    dec dword [dogz]
.nodog:
    cmp dword [over], 0
    jne .r
    mov eax, [frame]
    xor edx, edx
    div dword [speed]
    test edx, edx
    jnz .r                                 ; only move the blade every `speed` frames
    mov eax, [by]
    add eax, [dir]
    mov [by], eax
    mov ecx, [oh]
    add ecx, TIP+1                         ; lowest the blade may go
    cmp eax, ecx
    jl .a
    mov [by], ecx
    mov dword [dir], -1
.a: mov eax, [by]
    cmp eax, TIP-2                         ; highest the blade may go
    jg .r
    mov dword [by], TIP-2
    mov dword [dir], 1
.r: ret

;---------------------------------------------------------------- drawing
render:
    lea rdi, [outbuf]
    lea rsi, [sHome]                       ; home the cursor so each frame overwrites the last
    call puts
    lea rsi, [sTitle]
    call puts
    lea rsi, [sEol]
    call puts
    xor r8d, r8d
.row:
    cmp r8d, ROWS
    jge .rows_done
    mov eax, [by]
    cmp r8d, eax
    jne .nb
    lea rsi, [lnBlade]
    jmp .emit
.nb:
    lea rsi, [lnFoot]
    cmp r8d, 0
    je .emit
    lea rsi, [lnNailTop]
    cmp r8d, 1
    je .emit
    lea rsi, [lnNail]
    cmp r8d, 5
    jle .emit
    lea rsi, [lnTip]
    cmp r8d, TIP-1
    je .emit
    mov eax, [oh]
    add eax, TIP
    cmp r8d, eax
    jge .blank
    lea rsi, [lnEdge]
    jmp .emit
.blank:
    lea rsi, [lnBlank]
.emit:
    call puts
    lea rsi, [sEol]
    call puts
    inc r8d
    jmp .row
.rows_done:
    lea rsi, [lnFloor]                     ; the bin, then the dog next to it
    call puts
    sub rdi, 2                             ; back over the trailing CR LF
    lea rsi, [sDogZ]
    cmp dword [dogz], 0
    jle .dz
    lea rsi, [sDogMad]
.dz:
    call puts
    lea rsi, [sEol]
    call puts
    mov rsi, [msgA]
    call puts
    lea rsi, [sEol]
    call puts
    mov rsi, [msgB]
    call puts
    lea rsi, [sEol]
    call puts
    lea rsi, [sScore]
    call puts
    mov eax, [score]
    call putnum
    lea rsi, [sToe]
    call puts
    mov eax, [level]
    call putnum
    lea rsi, [sFing]
    call puts
    mov eax, [lives]
    call putnum
    lea rsi, [sDog]
    call puts
    mov eax, [patience]
    call putnum
    lea rsi, [sEol]
    call puts
    call flush
    ret

;---------------------------------------------------------------- entry
_start:
    rdtsc                                  ; seed from the cycle counter
    shl rdx, 32
    or rax, rdx
    mov [seed], eax
    cmp dword [seed], 0
    jne .seeded
    mov dword [seed], 0x2545F491
.seeded:
    mov eax, SYS_ioctl                     ; remember the terminal, then go raw (no echo, no line wait)
    xor edi, edi
    mov esi, TCGETS
    lea rdx, [orig]
    syscall
    lea rsi, [orig]
    lea rdi, [raw]
    mov ecx, 36
    rep movsb
    and dword [raw + 12], ~(2 | 8)         ; c_lflag: clear ICANON and ECHO
    mov byte [raw + 17 + 5], 0             ; VTIME = 0
    mov byte [raw + 17 + 6], 0             ; VMIN  = 0, so read() never blocks
    mov eax, SYS_ioctl
    xor edi, edi
    mov esi, TCSETS
    lea rdx, [raw]
    syscall
    lea rdi, [outbuf]
    lea rsi, [sClear]
    call puts
    call flush
    call init
.loop:
    xor eax, eax                           ; read(0, keybuf, 1)
    xor edi, edi
    lea rsi, [keybuf]
    mov edx, 1
    syscall
    cmp rax, 1
    jne .nokey
    movzx eax, byte [keybuf]
    cmp al, 'q'
    je .quit
    cmp al, 'Q'
    je .quit
    cmp al, ' '
    je .snap
    cmp al, 10
    je .snap
    cmp al, 13
    jne .nokey
.snap:
    call snap
.nokey:
    call step
    call render
    mov eax, SYS_nanosleep
    lea rdi, [nap]
    xor esi, esi
    syscall
    jmp .loop
.quit:
    mov eax, SYS_ioctl                     ; put the terminal back the way we found it
    xor edi, edi
    mov esi, TCSETS
    lea rdx, [orig]
    syscall
    lea rdi, [outbuf]
    lea rsi, [sShow]
    call puts
    call flush
    mov eax, SYS_exit
    xor edi, edi
    syscall
