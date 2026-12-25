varying vec3 vLocal;
varying vec3 vSurface;
varying vec3 vNorm;
uniform float time, seed, side, progress;
uniform sampler2D markings;
uniform vec3 tint;
const float PI=3.14159265;

float ridge(float x,float w){return exp(-x*x/(w*w));}
float ramp(float a,float b,float x){return smoothstep(a,b,x);}
vec3 palette(float t){
  return .58+.42*cos(6.28318*(vec3(.03,.68,.45)+t*vec3(.73,.6,.57)));
}
void main(){
  vec3 n=normalize(vNorm);
  vec3 normal=normalize(vSurface);
  vec3 R=reflect(vec3(0.,0.,-1.),n);
  float z=clamp(n.z,0.,1.);
  float f=1.-z;
  float u=vLocal.x;
  float a=atan(normal.y,normal.z);
  float v=normal.y;
  float e=abs(u);
  float d=e-.015;
  float s=time*.3+seed;
  vec3 white=vec3(1.);
  vec3 aqua=vec3(.09,.91,.89);
  vec3 deep=vec3(.015,.10,.53);
  vec3 sky=vec3(.62,.92,1.);
  float edge=ramp(.85,1.52,e);
  float sw=.5+.5*sin(a*2.8+u*3.7+1.6*sin(u+s*.3)+s*.4);
  float w=.50+.5*sin(3.*a+3.1*u+.85*cos(5.*u+s*.3));
  float b=.5+.5*cos(1.6*a+u*3.-.7*s);
  vec3 glass=mix(vec3(.86,.97,1.),sky,.22+.65*f);
  vec3 ink=mix(deep,tint,.38+.53*b);
  vec3 fill=mix(ink,aqua,sw*.72);
  fill=mix(fill,sky,pow(sw,5.)*.82);
  fill=mix(fill,deep,.46*w);
  fill+=vec3(.015,.10,.17)*sin(a*4.-.78*u);
  float strength=side<0.? .83+.14*sin(a+u*3.+s*.1):.055+.18*b;
  vec3 c=mix(glass,fill,strength);
  if(side>0.){
    c=mix(c,vec3(.44,.95,.94),.43*w);
    c=mix(c,white,.75*pow(b,3.));
  }
  // Refracted ribbons. Thin contours follow a common curve inside the glass.
  for(int k=0;k<5;k++){
    float i=float(k);
    float fil=v*.91 + .18*normal.z+.09*normal.x
       -.42*sin(2.65*u+.49*i+.22*s+.52*sin(u*3.7+.25*i))
       -.31*cos(i*1.56+u*2.1+s*.55)-.03*i+.14;
    float range=.16+.045*cos(i*1.31+u*3.2);
    float weight=ridge(fil,range)*(.46+.20*progress);
    vec3 dye=mix(tint,i<2.?aqua:vec3(.61,.6,1.),.5+.5*cos(u*3.2+.6*i+s*.5));
    if(k==4) dye=mix(aqua,white,.42+.45*cos(u*4.+s*.7));
    c=mix(c,dye,weight);
    float strands=.5+.5*sin(154.*fil+i*2.);
    c+=pow(strands,5.)*weight*vec3(.17,.20,.13);
    c=mix(c,mix(sky,white,.52),ridge(fil+.01,.010)*.52);
    c+=vec3(.45,.43,.35)*ridge(fil-.039,.005)*.65;
  }
  c=mix(c,sky,.17*edge);
  // Internal reflections and chromatic dispersion around the wall.
  float seam=ridge(d-.035,.032);
  c=mix(c,vec3(.04,.25,.62),.49*ridge(f-.57,.10)+.32*seam);
  c=mix(c,palette(f*1.45+.25*R.x+.3*R.y),(.26+.16*sw)*ridge(f-.48,.073));
  c+=.38*ridge(f-.67,.072)+.22*ridge(f-.36,.026);
  c=mix(c,vec3(.04,.25,.44),.76*ridge(f-.81,.041));
  c=mix(c,white,.84*ramp(.84,1.,f));
  float t=R.y-.18*R.x;
  float soft=ridge(t-.68,.25)*ramp(-.8,.25,R.z);
  float strip=ridge(t-.75,.084)*ramp(-.3,.4,R.z);
  c=mix(c,white,.27*soft+.62*strip);
  c+=.43*ridge(t-.68,.019)*ramp(-.59,.32,R.z);
  c+=.39*ridge(t+.82,.068)+.5*ridge(t+.92,.024);
  c+=.26*ridge(R.z+.30,.17)+.4*ridge(R.z+.69,.056);
  c+=.58*ridge(R.x+.92,.12)*ridge(R.z-.06,.53);
  c=mix(c,white,.39*ridge(R.x-.47,.19)*ramp(.09,.65,R.z));
  c+=.28*ridge(a-1.08,.06);
  c+=.13*ridge(a+.68,.17);
  c+=.14*ridge(u+.91,.12);
  c+=ridge(d-.09,.01)*.27+ridge(d-.022,.015)*.44;
  c*=1.-.36*ridge(d-.057,.013);
  c=mix(c,vec3(.70,.87,.99),.46*ridge(d,.011));
  c=mix(c,vec3(.015,.32,.57),.22*ridge(f-.8,.12));
  c=clamp(c,vec3(.0),vec3(1.));
  vec2 tex=vec2((u+.54)*1.18+.5,.50+a*2.05);
  if(tex.x>=0. && tex.x<1. && tex.y>=0. && tex.y<1. && normal.z>0.){
    c=mix(c,white,texture2D(markings,tex).a*.98);
  }
  gl_FragColor=vec4(c,1.);
}
