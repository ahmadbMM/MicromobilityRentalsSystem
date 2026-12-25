function openRosterImport(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  S._rim={company:_riderCo({company:S.ridersCompany})||RIDER_COMPANIES[0],rows:null,file:'',replace:false,busy:false,err:''};
  _rosterLoad(S._roster===null);_rimPaint(); // a read that failed is tried again for the dialog
}
