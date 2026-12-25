uniform vec2 res, origin;
uniform float span, shadow;
float band(float a,float w){return exp(-a*a/(w*w));}
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  vec2 xy=(uv-.5)*vec2(res.x/res.y,1.);
  vec3 c=mix(vec3(.94,.967,.997),vec3(.999,.999,.998),smoothstep(-.55,.48,xy.y-.45*xy.x));
  float x=xy.x,y=xy.y;
  float light=y-.51*x-.025*sin(x*5.+y*.5);
  float blend=smoothstep(.03,.54,abs(x));
  c+=.043*band(light+.06,.12);
  c-=vec3(.07,.036,.01)*band(light-.185,.14)*blend;
  c+=.04*band(light-.135,.04);
  c-=vec3(.08,.042,.017)*band(light+.19,.06)*blend;
  c+=.046*band(light+.14,.026);
  c-=vec3(.004,.015,.05)*band(light+.27,.042)*blend;
  c-=vec3(.016,.05,.014)*band(light+.3,.045)*blend;
  c-=vec3(.06,.025,.008)*band(light+.33,.051)*blend;
  vec2 q=(gl_FragCoord.xy-origin)/span;
  q.y-=q.x*.05;
  float shade=shadow*band(q.y,.056)*band(q.x,.33);
  c-=shade*vec3(.23,.146,.049);
  c-=shadow*vec3(.21,.10,.014)*band(q.y+.004,.026)*band(q.x+.16,.19);
  c+=shadow*vec3(.12,.12,.13)*band(q.y+.008-.021*cos(q.x*9.),.009)*band(q.x,.27);
  c-=shadow*vec3(.12,.005,.018)*band(q.y-.02,.027)*band(q.x-.20,.16);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(c+.013*(grain-.5),1.);
}
