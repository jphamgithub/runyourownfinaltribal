;; TOENAIL CLIPPER: the whole game (rules, physics, rendering) in hand-written WebAssembly text.
;; The host page only forwards taps, copies the framebuffer to a <canvas>, and shows the score.
;;
;; Memory map:   0 .. 307199   240x320 RGBA framebuffer (little-endian 0xAABBGGRR)
;;          327680 ..          8 clippings, 20 bytes each: x y vx vy (f32) + active (i32)
(module
  (memory (export "memory") 6)

  (global $seed (mut i32) (i32.const 2463534242))
  (global $score (mut i32) (i32.const 0))
  (global $lives (mut i32) (i32.const 3))
  (global $patience (mut i32) (i32.const 3))
  (global $level (mut i32) (i32.const 1))
  (global $over (mut i32) (i32.const 0))
  (global $cool (mut i32) (i32.const 0))
  (global $oh (mut f32) (f32.const 30))          ;; how far the nail overhangs the toe tip, in pixels
  (global $by (mut f32) (f32.const 200))         ;; clipper blade height
  (global $bdir (mut f32) (f32.const 1))
  (global $bspd (mut f32) (f32.const 1.5))
  (global $snap (mut i32) (i32.const 0))         ;; jaw-closing animation frames left
  (global $flash (mut i32) (i32.const 0))        ;; blood frames left
  (global $dogz (mut i32) (i32.const 0))         ;; dog grumble frames left
  (global $binz (mut i32) (i32.const 0))         ;; bin ding frames left
  (global $toe (mut i32) (i32.const 0))          ;; frames until the next toe appears
  (global $combo (mut i32) (i32.const 0))
  (global $msg (mut i32) (i32.const 0))
  (global $msgn (mut i32) (i32.const 0))
  (global $t (mut i32) (i32.const 0))

  (global $TIP f32 (f32.const 215))              ;; y of the end of the toe; nail past this is safe to cut

  ;; ---------- tiny helpers ----------
  (func $rand (result f32)                       ;; xorshift32 -> [0,1)
    (global.set $seed (i32.xor (global.get $seed) (i32.shl (global.get $seed) (i32.const 13))))
    (global.set $seed (i32.xor (global.get $seed) (i32.shr_u (global.get $seed) (i32.const 17))))
    (global.set $seed (i32.xor (global.get $seed) (i32.shl (global.get $seed) (i32.const 5))))
    (f32.div (f32.convert_i32_u (i32.shr_u (global.get $seed) (i32.const 8))) (f32.const 16777216)))

  (func $say (param $m i32)
    (global.set $msg (local.get $m))
    (global.set $msgn (i32.add (global.get $msgn) (i32.const 1))))

  (func $px (param $x i32) (param $y i32) (param $c i32)
    (if (i32.and (i32.lt_u (local.get $x) (i32.const 240)) (i32.lt_u (local.get $y) (i32.const 320)))
      (then (i32.store
        (i32.shl (i32.add (i32.mul (local.get $y) (i32.const 240)) (local.get $x)) (i32.const 2))
        (local.get $c)))))

  (func $rect (param $x i32) (param $y i32) (param $w i32) (param $h i32) (param $c i32)
    (local $i i32) (local $j i32)
    (block $bo (loop $lo
      (br_if $bo (i32.ge_s (local.get $j) (local.get $h)))
      (local.set $i (i32.const 0))
      (block $bi (loop $li
        (br_if $bi (i32.ge_s (local.get $i) (local.get $w)))
        (call $px (i32.add (local.get $x) (local.get $i)) (i32.add (local.get $y) (local.get $j)) (local.get $c))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $li)))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $lo))))

  (func $ell (param $cx i32) (param $cy i32) (param $rx i32) (param $ry i32) (param $c i32)
    (local $dx i32) (local $dy i32) (local $lim i32)
    (local.set $lim (i32.mul (i32.mul (local.get $rx) (local.get $rx)) (i32.mul (local.get $ry) (local.get $ry))))
    (local.set $dy (i32.sub (i32.const 0) (local.get $ry)))
    (block $bo (loop $lo
      (br_if $bo (i32.gt_s (local.get $dy) (local.get $ry)))
      (local.set $dx (i32.sub (i32.const 0) (local.get $rx)))
      (block $bi (loop $li
        (br_if $bi (i32.gt_s (local.get $dx) (local.get $rx)))
        (if (i32.le_s
              (i32.add
                (i32.mul (i32.mul (local.get $dx) (local.get $dx)) (i32.mul (local.get $ry) (local.get $ry)))
                (i32.mul (i32.mul (local.get $dy) (local.get $dy)) (i32.mul (local.get $rx) (local.get $rx))))
              (local.get $lim))
          (then (call $px (i32.add (local.get $cx) (local.get $dx)) (i32.add (local.get $cy) (local.get $dy)) (local.get $c))))
        (local.set $dx (i32.add (local.get $dx) (i32.const 1)))
        (br $li)))
      (local.set $dy (i32.add (local.get $dy) (i32.const 1)))
      (br $lo))))

  ;; ---------- game rules ----------
  (func $newToe
    (global.set $oh
      (f32.add
        (f32.min (f32.add (f32.const 24) (f32.mul (f32.convert_i32_s (global.get $level)) (f32.const 2))) (f32.const 46))
        (f32.mul (call $rand) (f32.const 8))))
    (global.set $bspd
      (f32.min (f32.add (f32.const 1.2) (f32.mul (f32.convert_i32_s (global.get $level)) (f32.const 0.3))) (f32.const 5)))
    (global.set $by (f32.const 200))
    (global.set $bdir (f32.const 1)))

  (func $init (export "init") (param $s i32)
    (global.set $seed (select (local.get $s) (i32.const 2463534242) (local.get $s)))
    (global.set $score (i32.const 0)) (global.set $lives (i32.const 3)) (global.set $patience (i32.const 3))
    (global.set $level (i32.const 1)) (global.set $over (i32.const 0)) (global.set $cool (i32.const 0))
    (global.set $snap (i32.const 0)) (global.set $flash (i32.const 0)) (global.set $dogz (i32.const 0))
    (global.set $binz (i32.const 0)) (global.set $toe (i32.const 0)) (global.set $combo (i32.const 0))
    (global.set $msg (i32.const 0))
    (memory.fill (i32.const 327680) (i32.const 0) (i32.const 160))
    (call $newToe))

  (func $spawn (param $x f32) (param $y f32)
    (local $i i32) (local $p i32)
    (block $done (loop $l
      (br_if $done (i32.ge_s (local.get $i) (i32.const 8)))
      (local.set $p (i32.add (i32.const 327680) (i32.mul (local.get $i) (i32.const 20))))
      (if (i32.eqz (i32.load offset=16 (local.get $p)))
        (then
          (f32.store (local.get $p) (local.get $x))
          (f32.store offset=4 (local.get $p) (local.get $y))
          (f32.store offset=8 (local.get $p) (f32.add (f32.mul (f32.sub (call $rand) (f32.const 0.5)) (f32.const 7)) (f32.const 0.8)))
          (f32.store offset=12 (local.get $p) (f32.sub (f32.const 0) (f32.add (f32.const 2) (f32.mul (call $rand) (f32.const 3)))))
          (i32.store offset=16 (local.get $p) (i32.const 1))
          (br $done)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))

  (func (export "tap")
    (local $rel f32) (local $r i32) (local $gain i32) (local $rm f32)
    (if (global.get $over)
      (then (if (i32.eqz (global.get $cool)) (then (call $init (i32.add (global.get $t) (i32.const 77))))) (return)))
    (if (i32.or (global.get $snap) (global.get $toe)) (then (return)))
    (global.set $snap (i32.const 14))
    (local.set $rel (f32.sub (global.get $by) (global.get $TIP)))
    (if (f32.lt (local.get $rel) (f32.const -1))
      (then
        ;; the blade bit into skin
        (global.set $lives (i32.sub (global.get $lives) (i32.const 1)))
        (global.set $flash (i32.const 34)) (global.set $combo (i32.const 0))
        (call $say (i32.const 5))
        (if (i32.le_s (global.get $lives) (i32.const 0)) (then (global.set $over (i32.const 1)) (global.set $cool (i32.const 70))))
        (return)))
    (local.set $rel (f32.max (local.get $rel) (f32.const 0)))
    (if (f32.ge (local.get $rel) (global.get $oh))
      (then (global.set $combo (i32.const 0)) (call $say (i32.const 4)) (return)))
    ;; a real cut: everything past the blade comes off and flies
    (local.set $r (i32.trunc_f32_s (local.get $rel)))
    (call $spawn (f32.const 120) (f32.add (global.get $TIP) (f32.add (local.get $rel) (f32.mul (f32.sub (global.get $oh) (local.get $rel)) (f32.const 0.5)))))
    (local.set $gain (i32.add
      (select (i32.sub (i32.const 12) (local.get $r)) (i32.const 1) (i32.gt_s (i32.sub (i32.const 12) (local.get $r)) (i32.const 1)))
      (i32.div_s (global.get $combo) (i32.const 2))))
    (global.set $combo (i32.add (global.get $combo) (i32.const 1)))
    (global.set $oh (local.get $rel))
    (if (i32.le_s (local.get $r) (i32.const 2))
      (then
        (global.set $oh (f32.const 0))
        (local.set $gain (i32.add (local.get $gain) (i32.add (i32.const 15) (i32.mul (global.get $level) (i32.const 3)))))
        (global.set $level (i32.add (global.get $level) (i32.const 1)))
        (global.set $toe (i32.const 55))
        (call $say (i32.const 1)))
      (else
        (call $say (select (i32.const 3) (i32.const 2) (i32.le_s (local.get $r) (i32.const 6))))))
    (global.set $score (i32.add (global.get $score) (local.get $gain))))

  (func $chunks
    (local $i i32) (local $p i32) (local $x f32) (local $y f32)
    (block $done (loop $l
      (br_if $done (i32.ge_s (local.get $i) (i32.const 8)))
      (local.set $p (i32.add (i32.const 327680) (i32.mul (local.get $i) (i32.const 20))))
      (if (i32.load offset=16 (local.get $p))
        (then
          (local.set $x (f32.add (f32.load (local.get $p)) (f32.load offset=8 (local.get $p))))
          (local.set $y (f32.add (f32.load offset=4 (local.get $p)) (f32.load offset=12 (local.get $p))))
          (f32.store offset=12 (local.get $p) (f32.add (f32.load offset=12 (local.get $p)) (f32.const 0.25)))
          (f32.store (local.get $p) (local.get $x)) (f32.store offset=4 (local.get $p) (local.get $y))
          (if (f32.ge (local.get $y) (f32.const 288))
            (then
              (i32.store offset=16 (local.get $p) (i32.const 0))
              (if (i32.and (f32.gt (local.get $x) (f32.const 8)) (f32.lt (local.get $x) (f32.const 52)))
                (then (global.set $score (i32.add (global.get $score) (i32.const 5))) (global.set $binz (i32.const 22)) (call $say (i32.const 7))))
              (if (i32.and (f32.gt (local.get $x) (f32.const 156)) (f32.lt (local.get $x) (f32.const 234)))
                (then
                  (global.set $dogz (i32.const 44)) (call $say (i32.const 6))
                  (global.set $patience (i32.sub (global.get $patience) (i32.const 1)))
                  (if (i32.le_s (global.get $patience) (i32.const 0))
                    (then (global.set $over (i32.const 1)) (global.set $cool (i32.const 70)))))))
            (else
              (if (i32.or (f32.lt (local.get $x) (f32.const -10)) (f32.gt (local.get $x) (f32.const 250)))
                (then (i32.store offset=16 (local.get $p) (i32.const 0))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))

  (func $render
    (local $i i32) (local $p i32) (local $b i32) (local $g i32) (local $o i32) (local $ox i32) (local $d i32)
    ;; room
    (call $rect (i32.const 0) (i32.const 0) (i32.const 240) (i32.const 252) (i32.const 0xFFEAE3CF))
    (call $rect (i32.const 0) (i32.const 252) (i32.const 240) (i32.const 68) (i32.const 0xFF5A8AB8))
    (call $rect (i32.const 0) (i32.const 250) (i32.const 240) (i32.const 3) (i32.const 0xFF486E92))
    ;; foot
    (call $ell (i32.const 120) (i32.const 150) (i32.const 81) (i32.const 68) (i32.const 0xFF7A97D9))
    (call $rect (i32.const 39) (i32.const 20) (i32.const 162) (i32.const 130) (i32.const 0xFF7A97D9))
    (call $ell (i32.const 120) (i32.const 150) (i32.const 78) (i32.const 65) (i32.const 0xFF96B8F0))
    (call $rect (i32.const 42) (i32.const 20) (i32.const 156) (i32.const 130) (i32.const 0xFF96B8F0))
    ;; a few hairs, because it is a foot
    (call $rect (i32.const 70) (i32.const 60) (i32.const 1) (i32.const 5) (i32.const 0xFF2A3A4A))
    (call $rect (i32.const 160) (i32.const 80) (i32.const 1) (i32.const 5) (i32.const 0xFF2A3A4A))
    (call $rect (i32.const 150) (i32.const 50) (i32.const 1) (i32.const 4) (i32.const 0xFF2A3A4A))
    (call $rect (i32.const 82) (i32.const 96) (i32.const 1) (i32.const 5) (i32.const 0xFF2A3A4A))
    ;; the nail
    (call $rect (i32.const 90) (i32.const 122) (i32.const 60) (i32.const 94) (i32.const 0xFFB0B8E8))
    (call $ell (i32.const 120) (i32.const 124) (i32.const 30) (i32.const 12) (i32.const 0xFFB0B8E8))
    (call $rect (i32.const 92) (i32.const 124) (i32.const 56) (i32.const 91) (i32.const 0xFFD6DCF9))
    (call $ell (i32.const 120) (i32.const 124) (i32.const 28) (i32.const 10) (i32.const 0xFFD6DCF9))
    (call $rect (i32.const 98) (i32.const 130) (i32.const 8) (i32.const 40) (i32.const 0xFFE4E8FC))   ;; shine
    (local.set $o (i32.trunc_f32_s (global.get $oh)))
    (if (i32.gt_s (local.get $o) (i32.const 0))
      (then
        (call $rect (i32.const 90) (i32.const 215) (i32.const 60) (i32.add (local.get $o) (i32.const 2)) (i32.const 0xFFB0B8E8))
        (call $rect (i32.const 92) (i32.const 215) (i32.const 56) (local.get $o) (i32.const 0xFFE8FBFF))))
    ;; bin
    (call $rect (i32.const 10) (i32.const 262) (i32.const 40) (i32.const 38) (i32.const 0xFF68605A))
    (call $rect (i32.const 8) (i32.const 258) (i32.const 44) (i32.const 6)
      (select (i32.const 0xFF7DDC7D) (i32.const 0xFF8C847D) (i32.gt_s (global.get $binz) (i32.const 0))))
    (call $rect (i32.const 20) (i32.const 270) (i32.const 3) (i32.const 24) (i32.const 0xFF58504A))
    (call $rect (i32.const 36) (i32.const 270) (i32.const 3) (i32.const 24) (i32.const 0xFF58504A))
    ;; dog: dozing, and cross when a clipping lands on him
    (local.set $ox (select (i32.sub (i32.mul (i32.and (i32.shr_u (global.get $t) (i32.const 1)) (i32.const 1)) (i32.const 3)) (i32.const 1)) (i32.const 0) (i32.gt_s (global.get $dogz) (i32.const 0))))
    (call $ell (i32.add (i32.const 198) (local.get $ox)) (i32.const 293) (i32.const 34) (i32.const 17) (i32.const 0xFF3A5A8A))
    (call $ell (i32.add (i32.const 170) (local.get $ox)) (i32.const 286) (i32.const 14) (i32.const 12) (i32.const 0xFF3A5A8A))
    (call $ell (i32.add (i32.const 166) (local.get $ox)) (i32.const 276) (i32.const 5) (i32.const 9) (i32.const 0xFF20385A))
    (call $ell (i32.add (i32.const 160) (local.get $ox)) (i32.const 290) (i32.const 6) (i32.const 4) (i32.const 0xFF6A8CB0))
    (if (i32.gt_s (global.get $dogz) (i32.const 0))
      (then
        (call $rect (i32.add (i32.const 164) (local.get $ox)) (i32.const 283) (i32.const 4) (i32.const 3) (i32.const 0xFF1D17C0))
        (call $rect (i32.add (i32.const 174) (local.get $ox)) (i32.const 283) (i32.const 4) (i32.const 3) (i32.const 0xFF1D17C0)))
      (else
        (call $rect (i32.const 163) (i32.const 285) (i32.const 5) (i32.const 1) (i32.const 0xFF20385A))
        (call $rect (i32.const 173) (i32.const 285) (i32.const 5) (i32.const 1) (i32.const 0xFF20385A))
        ;; Z z z
        (local.set $d (i32.rem_u (i32.shr_u (global.get $t) (i32.const 3)) (i32.const 14)))
        (call $rect (i32.const 150) (i32.sub (i32.const 268) (local.get $d)) (i32.const 5) (i32.const 1) (i32.const 0xFFFFFFFF))
        (call $px (i32.const 153) (i32.sub (i32.const 269) (local.get $d)) (i32.const 0xFFFFFFFF))
        (call $px (i32.const 152) (i32.sub (i32.const 270) (local.get $d)) (i32.const 0xFFFFFFFF))
        (call $rect (i32.const 150) (i32.sub (i32.const 271) (local.get $d)) (i32.const 5) (i32.const 1) (i32.const 0xFFFFFFFF))))
    ;; clippings in flight
    (local.set $i (i32.const 0))
    (block $done (loop $l
      (br_if $done (i32.ge_s (local.get $i) (i32.const 8)))
      (local.set $p (i32.add (i32.const 327680) (i32.mul (local.get $i) (i32.const 20))))
      (if (i32.load offset=16 (local.get $p))
        (then (call $rect (i32.trunc_f32_s (f32.load (local.get $p))) (i32.trunc_f32_s (f32.load offset=4 (local.get $p))) (i32.const 12) (i32.const 4) (i32.const 0xFFC8F7FF))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    ;; the clipper: two jaws that close on the cut line, red handles
    (local.set $b (i32.trunc_f32_s (global.get $by)))
    (local.set $g (i32.trunc_f32_s (f32.mul (f32.abs (f32.sub (f32.convert_i32_s (global.get $snap)) (f32.const 7))) (f32.const 1.3))))
    (call $rect (i32.const 52) (i32.sub (i32.sub (local.get $b) (local.get $g)) (i32.const 6)) (i32.const 132) (i32.const 6) (i32.const 0xFFADA49A))
    (call $rect (i32.const 52) (i32.add (local.get $b) (local.get $g)) (i32.const 132) (i32.const 6) (i32.const 0xFFADA49A))
    (call $rect (i32.const 52) (i32.sub (i32.sub (local.get $b) (local.get $g)) (i32.const 1)) (i32.const 132) (i32.const 1) (i32.const 0xFFFFFFFF))
    (call $rect (i32.const 184) (i32.sub (i32.sub (local.get $b) (local.get $g)) (i32.const 8)) (i32.const 50) (i32.const 8) (i32.const 0xFF3A3AD6))
    (call $rect (i32.const 184) (i32.add (local.get $b) (local.get $g)) (i32.const 50) (i32.const 8) (i32.const 0xFF3A3AD6))
    ;; blood
    (if (i32.gt_s (global.get $flash) (i32.const 0))
      (then
        (local.set $d (i32.sub (i32.const 34) (global.get $flash)))
        (call $ell (i32.const 120) (i32.const 214) (i32.add (i32.const 5) (i32.shr_u (local.get $d) (i32.const 2))) (i32.add (i32.const 5) (i32.shr_u (local.get $d) (i32.const 2))) (i32.const 0xFF1D17C0))
        (call $rect (i32.const 118) (i32.const 214) (i32.const 4) (local.get $d) (i32.const 0xFF1D17C0)))))

  (func (export "tick")
    (local $ymax f32)
    (global.set $t (i32.add (global.get $t) (i32.const 1)))
    (if (i32.gt_s (global.get $flash) (i32.const 0)) (then (global.set $flash (i32.sub (global.get $flash) (i32.const 1)))))
    (if (i32.gt_s (global.get $dogz) (i32.const 0)) (then (global.set $dogz (i32.sub (global.get $dogz) (i32.const 1)))))
    (if (i32.gt_s (global.get $binz) (i32.const 0)) (then (global.set $binz (i32.sub (global.get $binz) (i32.const 1)))))
    (if (i32.gt_s (global.get $cool) (i32.const 0)) (then (global.set $cool (i32.sub (global.get $cool) (i32.const 1)))))
    (if (i32.gt_s (global.get $snap) (i32.const 0)) (then (global.set $snap (i32.sub (global.get $snap) (i32.const 1)))))
    (if (i32.eqz (global.get $over))
      (then
        (if (i32.gt_s (global.get $toe) (i32.const 0))
          (then
            (global.set $toe (i32.sub (global.get $toe) (i32.const 1)))
            (if (i32.eqz (global.get $toe)) (then (call $newToe) (call $say (i32.const 8)))))
          (else
            (local.set $ymax (f32.add (f32.add (global.get $TIP) (global.get $oh)) (f32.const 12)))
            (global.set $by (f32.add (global.get $by) (f32.mul (global.get $bdir) (global.get $bspd))))
            (if (f32.ge (global.get $by) (local.get $ymax)) (then (global.set $by (local.get $ymax)) (global.set $bdir (f32.const -1))))
            (if (f32.le (global.get $by) (f32.const 198)) (then (global.set $by (f32.const 198)) (global.set $bdir (f32.const 1))))))))
    (call $chunks)
    (call $render))

  (func (export "score") (result i32) (global.get $score))
  (func (export "lives") (result i32) (global.get $lives))
  (func (export "patience") (result i32) (global.get $patience))
  (func (export "level") (result i32) (global.get $level))
  (func (export "over") (result i32) (global.get $over))
  (func (export "cool") (result i32) (global.get $cool))
  (func (export "msg") (result i32) (global.get $msg))
  (func (export "msgn") (result i32) (global.get $msgn))
)
